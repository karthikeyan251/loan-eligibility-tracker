import Decimal from "decimal.js";
import { TransactionType } from "@/generated/prisma/enums";
import { PLATFORM_PRESETS } from "@/lib/import/presets";
import type {
  ColumnMappingConfig,
  DateFormatOption,
  NormalizedImportRow,
  RawParsedRow,
  RowError,
  SourcePlatform,
} from "@/lib/import/types";

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const FAILED_STATUS_REGEX =
  /\b(fail|failed|pending|declined|cancel|cancelled|canceled|revers|reversed|error)\b/i;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function buildValidIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseStatementDate(
  raw: string,
  format: DateFormatOption
): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Strip trailing time part if present (e.g. "05/12/2026 14:30:00" or "2026-12-05T09:15:00Z")
  const datePart = cleaned.split(/[T\s]+/)[0] ?? cleaned;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(datePart);
  if (isoMatch) {
    return buildValidIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g. 05-Dec-2026)
  const monMatch = /^(\d{1,2})[-\s/]([a-zA-Z]{3})[-\s/](\d{2,4})$/.exec(cleaned);
  if (monMatch) {
    const day = Number(monMatch[1]);
    const month = MONTHS[monMatch[2]!.toLowerCase()];
    let year = Number(monMatch[3]);
    if (year < 100) year += 2000;
    if (month) return buildValidIsoDate(year, month, day);
  }

  // DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY
  const slashMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(datePart);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;

    if (format === "MM/DD/YYYY") {
      return buildValidIsoDate(year, p1, p2);
    }
    if (format === "DD/MM/YYYY") {
      return buildValidIsoDate(year, p2, p1);
    }
    // AUTO: if first part > 12 -> DD/MM; if second part > 12 -> MM/DD; default DD/MM (Indian standard)
    if (p2 > 12 && p1 <= 12) {
      return buildValidIsoDate(year, p1, p2);
    }
    return buildValidIsoDate(year, p2, p1);
  }

  // Fallback native Date parse for "Dec 05, 2026" etc.
  const fallback = new Date(cleaned);
  if (!Number.isNaN(fallback.getTime())) {
    return buildValidIsoDate(
      fallback.getUTCFullYear(),
      fallback.getUTCMonth() + 1,
      fallback.getUTCDate()
    );
  }

  return null;
}

export function parseMoneyValue(raw: string): {
  amount: Decimal;
  isNegative: boolean;
  suffixDirection: TransactionType | null;
} | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || trimmed === "--") return null;

  let suffixDirection: TransactionType | null = null;
  if (/\b(cr|credit)\b/i.test(trimmed)) {
    suffixDirection = TransactionType.INCOME;
  } else if (/\b(dr|debit)\b/i.test(trimmed)) {
    suffixDirection = TransactionType.EXPENSE;
  }

  const isParenNegative = /^\(.*\)$/.test(trimmed);
  const numericStr = trimmed
    .replace(/[₹,]/g, "")
    .replace(/\b(inr|rs\.?|cr|dr|credit|debit)\b/gi, "")
    .replace(/[()\s]/g, "");

  if (!/^[+-]?\d+(\.\d+)?$/.test(numericStr)) {
    return null;
  }

  try {
    const dec = new Decimal(numericStr);
    const isNegative = isParenNegative || dec.isNegative();
    return {
      amount: dec.abs(),
      isNegative,
      suffixDirection,
    };
  } catch {
    return null;
  }
}

function resolveTypeFromText(raw: string): TransactionType | null {
  const norm = raw.trim().toLowerCase();
  if (!norm) return null;
  if (
    norm === "cr" ||
    norm === "c" ||
    norm.includes("credit") ||
    norm.includes("received") ||
    norm.includes("deposit") ||
    norm === "in" ||
    norm === "income"
  ) {
    return TransactionType.INCOME;
  }
  if (
    norm === "dr" ||
    norm === "d" ||
    norm.includes("debit") ||
    norm.includes("paid") ||
    norm.includes("withdraw") ||
    norm === "out" ||
    norm === "expense"
  ) {
    return TransactionType.EXPENSE;
  }
  return null;
}

export function normalizeImportRows(params: {
  rows: RawParsedRow[];
  mapping: ColumnMappingConfig;
  platform: SourcePlatform;
}): {
  normalized: NormalizedImportRow[];
  errors: RowError[];
  skippedStatusCount: number;
} {
  const { rows, mapping, platform } = params;
  const preset = PLATFORM_PRESETS[platform] ?? PLATFORM_PRESETS.OTHER;
  const normalized: NormalizedImportRow[] = [];
  const errors: RowError[] = [];
  let skippedStatusCount = 0;

  for (const row of rows) {
    const cells = row.cells;

    // 1. Check status column if mapped
    if (mapping.statusColumn) {
      const statusVal = (cells[mapping.statusColumn] ?? "").trim();
      if (statusVal && FAILED_STATUS_REGEX.test(statusVal)) {
        skippedStatusCount += 1;
        errors.push({
          rowNumber: row.rowNumber,
          reason: `Skipped row with status "${statusVal}"`,
          rawRow: cells,
        });
        continue;
      }
    }

    // 2. Date
    const rawDate = (cells[mapping.dateColumn] ?? "").trim();
    const dateIso = parseStatementDate(rawDate, mapping.dateFormat);
    if (!dateIso) {
      errors.push({
        rowNumber: row.rowNumber,
        reason: `Invalid or missing date "${rawDate}"`,
        rawRow: cells,
      });
      continue;
    }

    // 3. Description
    const description = (cells[mapping.descriptionColumn] ?? "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 200);
    if (description.length < 2) {
      errors.push({
        rowNumber: row.rowNumber,
        reason: "Missing or too-short description",
        rawRow: cells,
      });
      continue;
    }

    // 4. Amount & Direction
    let resolvedAmount: Decimal | null = null;
    let resolvedType: TransactionType | null = null;

    if (mapping.amountStyle === "separate_debit_credit") {
      const rawDebit = mapping.debitColumn
        ? (cells[mapping.debitColumn] ?? "").trim()
        : "";
      const rawCredit = mapping.creditColumn
        ? (cells[mapping.creditColumn] ?? "").trim()
        : "";

      const parsedDebit = rawDebit ? parseMoneyValue(rawDebit) : null;
      const parsedCredit = rawCredit ? parseMoneyValue(rawCredit) : null;

      if (parsedDebit && parsedDebit.amount.gt(0) && (!parsedCredit || parsedCredit.amount.eq(0))) {
        resolvedAmount = parsedDebit.amount;
        resolvedType = TransactionType.EXPENSE;
      } else if (
        parsedCredit &&
        parsedCredit.amount.gt(0) &&
        (!parsedDebit || parsedDebit.amount.eq(0))
      ) {
        resolvedAmount = parsedCredit.amount;
        resolvedType = TransactionType.INCOME;
      }
    } else {
      const rawAmount = mapping.amountColumn
        ? (cells[mapping.amountColumn] ?? "").trim()
        : "";
      const parsedAmount = rawAmount ? parseMoneyValue(rawAmount) : null;
      if (parsedAmount && parsedAmount.amount.gt(0)) {
        resolvedAmount = parsedAmount.amount;

        if (mapping.amountStyle === "amount_with_type" && mapping.typeColumn) {
          resolvedType = resolveTypeFromText(cells[mapping.typeColumn] ?? "");
        }

        if (!resolvedType) {
          resolvedType =
            parsedAmount.suffixDirection ??
            (parsedAmount.isNegative
              ? TransactionType.EXPENSE
              : TransactionType.INCOME);
        }
      }
    }

    if (!resolvedAmount || resolvedAmount.lte(0) || !resolvedType) {
      errors.push({
        rowNumber: row.rowNumber,
        reason: "Invalid, zero, or ambiguous amount/type",
        rawRow: cells,
      });
      continue;
    }

    normalized.push({
      rowNumber: row.rowNumber,
      dateIso,
      description,
      amount: resolvedAmount.toFixed(2),
      type: resolvedType,
      paymentMethod: preset.defaultPaymentMethod,
      rawRow: cells,
    });
  }

  return { normalized, errors, skippedStatusCount };
}
