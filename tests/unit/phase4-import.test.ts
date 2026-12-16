import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import {
  Category,
  Role,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";
import { categorizeTransaction } from "@/lib/import/categorize";
import {
  computeTokenSimilarity,
  detectDuplicates,
} from "@/lib/import/dedupe";
import { parseMoneyValue, parseStatementDate } from "@/lib/import/normalize";
import { parseStatementFile } from "@/lib/import/parsers";
import { UNSUPPORTED_PDF_MESSAGE } from "@/lib/import/parsers/pdf";
import { runImportPreviewPipeline } from "@/lib/import/pipeline";
import { suggestMappingFromHeaders } from "@/lib/import/presets";
import { detectOwnAccountTransfers } from "@/lib/import/transfer";
import { validateImportFile } from "@/lib/import/validate";
import { buildTransactionFingerprint } from "@/lib/transactions/fingerprint";

const mockGetSessionUser = vi.fn();
const mockFindProfile = vi.fn();

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: () => mockGetSessionUser(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    userProfile: {
      findUnique: (...args: unknown[]) => mockFindProfile(...args),
    },
  },
}));

const SAMPLES_DIR = path.resolve(process.cwd(), "samples");

describe("File validation & magic-byte security", () => {
  it("accepts valid CSV, XLSX, and PDF sample files", () => {
    const csvBuf = fs.readFileSync(path.join(SAMPLES_DIR, "gpay-sample.csv"));
    const xlsxBuf = fs.readFileSync(path.join(SAMPLES_DIR, "bank-sample.xlsx"));
    const pdfBuf = fs.readFileSync(path.join(SAMPLES_DIR, "bank-sample.pdf"));

    expect(
      validateImportFile({
        fileName: "gpay-sample.csv",
        mimeType: "text/csv",
        buffer: csvBuf,
      }).ok
    ).toBe(true);

    expect(
      validateImportFile({
        fileName: "bank-sample.xlsx",
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer: xlsxBuf,
      }).ok
    ).toBe(true);

    expect(
      validateImportFile({
        fileName: "bank-sample.pdf",
        mimeType: "application/pdf",
        buffer: pdfBuf,
      }).ok
    ).toBe(true);
  });

  it("rejects disguised executables, macro-enabled xlsx, and invalid extensions", () => {
    const exeDisguised = validateImportFile({
      fileName: "malware.csv",
      mimeType: "text/csv",
      buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00]),
    });
    expect(exeDisguised.ok).toBe(false);

    const macroXlsx = validateImportFile({
      fileName: "statement.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.concat([
        Buffer.from([0x50, 0x4b, 0x03, 0x04]),
        Buffer.from("xl/vbaProject.bin"),
      ]),
    });
    expect(macroXlsx.ok).toBe(false);
    if (!macroXlsx.ok) {
      expect(macroXlsx.code).toBe("MACROS_NOT_ALLOWED");
    }

    const badExt = validateImportFile({
      fileName: "script.js",
      mimeType: "text/plain",
      buffer: Buffer.from("console.log(1)"),
    });
    expect(badExt.ok).toBe(false);
  });
});

describe("Sample parsers & normalization pipeline", () => {
  it("parses gpay-sample.csv, skips FAILED row, detects transfer & avoids duplicates on re-import", async () => {
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, "gpay-sample.csv"));
    const parsed = await parseStatementFile({ fileType: "csv", buffer: buf });
    const mapping = suggestMappingFromHeaders(parsed.headers, "GOOGLE_PAY");

    const preview1 = runImportPreviewPipeline({
      userId: "user-1",
      userName: "Aarav Sharma",
      platform: "GOOGLE_PAY",
      mapping,
      rawRows: parsed.rows,
      existingTransactions: [],
    });

    // 8 rows total: 1 FAILED skipped (errorCount=1), 7 normalized
    expect(preview1.summary.totalParsed).toBe(8);
    expect(preview1.summary.errorCount).toBe(1);
    expect(preview1.rows).toHaveLength(7);
    expect(preview1.summary.importableCount).toBe(7);
    expect(preview1.summary.transfersCount).toBe(1); // Self Transfer to Savings

    // Simulate re-importing the exact same file after commit
    const committedDbRows = preview1.rows.map((r, idx) => ({
      id: `tx-${idx}`,
      amount: r.amount,
      transactionType: r.type,
      category: r.suggestedCategory,
      source: TransactionSource.IMPORT,
      description: r.description,
      dateIso: r.dateIso,
      fingerprint: buildTransactionFingerprint({
        userId: "user-1",
        dateIso: r.dateIso,
        amount: r.amount,
        type: r.type,
        description: r.description,
      }),
    }));

    const preview2 = runImportPreviewPipeline({
      userId: "user-1",
      userName: "Aarav Sharma",
      platform: "GOOGLE_PAY",
      mapping,
      rawRows: parsed.rows,
      existingTransactions: committedDbRows,
    });

    expect(preview2.summary.importableCount).toBe(0);
    expect(preview2.summary.exactDuplicatesCount).toBe(7);
  });

  it("parses phonepe-sample.csv with DD-MMM-YYYY dates and skips PENDING rows", async () => {
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, "phonepe-sample.csv"));
    const parsed = await parseStatementFile({ fileType: "csv", buffer: buf });
    const mapping = suggestMappingFromHeaders(parsed.headers, "PHONEPE");

    const preview = runImportPreviewPipeline({
      userId: "user-1",
      platform: "PHONEPE",
      mapping,
      rawRows: parsed.rows,
      existingTransactions: [],
    });

    expect(preview.summary.totalParsed).toBe(7);
    expect(preview.summary.errorCount).toBe(1); // PENDING Coursera row skipped
    expect(preview.rows).toHaveLength(6);
    expect(preview.rows[0]?.dateIso).toBe("2026-12-01");
    expect(preview.rows[0]?.suggestedCategory).toBe(Category.FOOD);
  });

  it("parses multi-sheet bank-sample.xlsx skipping preamble lines and pairing 2-day transfers", async () => {
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, "bank-sample.xlsx"));
    const parsed = await parseStatementFile({ fileType: "xlsx", buffer: buf });

    expect(parsed.sheets).toEqual(["Savings_Account", "Interest_Summary"]);
    expect(parsed.headers).toContain("Txn Date");
    expect(parsed.headers).toContain("Narration");

    const mapping = suggestMappingFromHeaders(
      parsed.headers,
      "BANK",
      parsed.activeSheet
    );
    const preview = runImportPreviewPipeline({
      userId: "user-1",
      platform: "BANK",
      mapping,
      rawRows: parsed.rows,
      existingTransactions: [],
    });

    expect(preview.rows).toHaveLength(7);
    // Both the 05/12 debit 15000 and 06/12 credit 15000 should be marked as own-account transfers
    const transferRows = preview.rows.filter((r) => r.isOwnAccountTransfer);
    expect(transferRows.length).toBeGreaterThanOrEqual(2);
  });

  it("parses bank-sample.pdf using pdfjs-dist and handles malformed PDF gracefully", async () => {
    const buf = fs.readFileSync(path.join(SAMPLES_DIR, "bank-sample.pdf"));
    const parsed = await parseStatementFile({ fileType: "pdf", buffer: buf });

    expect(parsed.pdfBestEffort).toBe(true);
    expect(parsed.unsupportedPdfMessage).toBeUndefined();
    expect(parsed.rows.length).toBeGreaterThanOrEqual(5);

    const brokenPdf = await parseStatementFile({
      fileType: "pdf",
      buffer: Buffer.from("%PDF-1.4\nnot-a-valid-table"),
    });
    expect(brokenPdf.unsupportedPdfMessage).toBe(UNSUPPORTED_PDF_MESSAGE);
  });
});

describe("Normalization, categorizer, transfer & fuzzy dedupe unit rules", () => {
  it("parses Indian dates and money formats (₹, commas, Dr/Cr, parenthesised)", () => {
    expect(parseStatementDate("05/12/2026", "DD/MM/YYYY")).toBe("2026-12-05");
    expect(parseStatementDate("05-Dec-2026", "DD-MMM-YYYY")).toBe("2026-12-05");
    expect(parseStatementDate("2026-12-05", "YYYY-MM-DD")).toBe("2026-12-05");

    const p1 = parseMoneyValue("₹1,25,000.50 Cr");
    expect(p1?.amount.toFixed(2)).toBe("125000.50");
    expect(p1?.suffixDirection).toBe(TransactionType.INCOME);

    const p2 = parseMoneyValue("(2,450.00)");
    expect(p2?.amount.toFixed(2)).toBe("2450.00");
    expect(p2?.isNegative).toBe(true);
  });

  it("categorizes known Indian merchants and marks unknown as low confidence OTHER", () => {
    expect(
      categorizeTransaction("SWIGGY INSTAMART", TransactionType.EXPENSE).category
    ).toBe(Category.FOOD);
    expect(
      categorizeTransaction("NACH AUTO LOAN EMI", TransactionType.EXPENSE).category
    ).toBe(Category.EMI);
    expect(
      categorizeTransaction("SALARY CREDIT", TransactionType.INCOME).category
    ).toBe(Category.SALARY);

    const unknown = categorizeTransaction(
      "XYZ VENDOR 98123",
      TransactionType.EXPENSE
    );
    expect(unknown.category).toBe(Category.OTHER);
    expect(unknown.confidence).toBe("low");
  });

  it("detects own-account transfers via user name and 2-day equal-amount pair", () => {
    const map = detectOwnAccountTransfers(
      [
        {
          rowNumber: 1,
          dateIso: "2026-12-01",
          description: "NEFT to Aarav Sharma",
          amount: "5000.00",
          type: TransactionType.EXPENSE,
          paymentMethod: "BANK_TRANSFER",
          rawRow: {},
        },
        {
          rowNumber: 2,
          dateIso: "2026-12-03",
          description: "IMPS Transfer Out",
          amount: "8000.00",
          type: TransactionType.EXPENSE,
          paymentMethod: "BANK_TRANSFER",
          rawRow: {},
        },
        {
          rowNumber: 3,
          dateIso: "2026-12-04",
          description: "IMPS Transfer In",
          amount: "8000.00",
          type: TransactionType.INCOME,
          paymentMethod: "BANK_TRANSFER",
          rawRow: {},
        },
      ],
      "Aarav Sharma"
    );

    expect(map.get(1)?.isOwnAccountTransfer).toBe(true);
    expect(map.get(2)?.isOwnAccountTransfer).toBe(true);
    expect(map.get(3)?.isOwnAccountTransfer).toBe(true);
  });

  it("flags fuzzy duplicates against MANUAL entries within +/-1 day and >=0.6 similarity", () => {
    expect(computeTokenSimilarity("Swiggy Food Order", "Swiggy Order")).toBeGreaterThanOrEqual(
      0.6
    );

    const dedupe = detectDuplicates({
      userId: "user-1",
      rows: [
        {
          rowNumber: 1,
          dateIso: "2026-12-05",
          description: "Swiggy Food Order",
          amount: "485.00",
          type: TransactionType.EXPENSE,
          paymentMethod: "UPI",
          rawRow: {},
        },
      ],
      existingTransactions: [
        {
          id: "manual-1",
          amount: "485.00",
          transactionType: TransactionType.EXPENSE,
          category: Category.FOOD,
          source: TransactionSource.MANUAL,
          description: "Swiggy Order",
          dateIso: "2026-12-04",
          fingerprint: "manual-fp",
        },
      ],
    });

    const res = dedupe.get(1);
    expect(res?.duplicateStatus).toBe("POSSIBLE_DUPLICATE");
    expect(res?.fuzzyMatch?.transactionId).toBe("manual-1");
  });
});

describe("Import consent gate", () => {
  it("blocks POST /api/imports with 403 CONSENT_REQUIRED when consent is false", async () => {
    mockGetSessionUser.mockResolvedValue({
      id: "user-1",
      name: "Aarav",
      email: "aarav@loanwise.demo",
      role: Role.USER,
    });
    mockFindProfile.mockResolvedValue({ consentFinancialProcessing: false });

    const { POST } = await import("@/app/api/imports/route");
    const form = new FormData();
    form.append("sourcePlatform", "BANK");
    const req = new NextRequest("http://localhost:3000/api/imports", {
      method: "POST",
      body: form,
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
    const json = (await res.json()) as { error: { code: string } };
    expect(json.error.code).toBe("CONSENT_REQUIRED");
  });
});
