import { buildImportStorageKey } from "@/lib/import/storage-key";
import { connection, type NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { ImportStatus } from "@/generated/prisma/enums";
import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { parseStatementFile } from "@/lib/import/parsers";
import { suggestMappingFromHeaders } from "@/lib/import/presets";
import type { SourcePlatform } from "@/lib/import/types";
import { validateImportFile } from "@/lib/import/validate";
import { getStorageProvider } from "@/lib/storage";
import { sourcePlatformSchema } from "@/lib/validators/import";

export async function GET() {
  await connection();
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const imports = await prisma.transactionImport.findMany({
      where: { userId: sessionUser.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return ok(
      imports.map((imp) => ({
        id: imp.id,
        fileName: imp.fileName,
        fileType: imp.fileType,
        sourcePlatform: imp.sourcePlatform,
        status: imp.status,
        totalRows: imp.totalRows,
        importedRows: imp.importedRows,
        skippedDuplicates: imp.skippedDuplicates,
        skippedTransfers: imp.skippedTransfers,
        failedRows: imp.failedRows,
        errorReport: imp.errorReport,
        createdAt: imp.createdAt.toISOString(),
        completedAt: imp.completedAt ? imp.completedAt.toISOString() : null,
      }))
    );
  } catch {
    console.error("[GET /api/imports] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to fetch import history.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    // Consent gate
    const profile = await prisma.userProfile.findUnique({
      where: { userId: sessionUser.id },
      select: { consentFinancialProcessing: true },
    });

    if (!profile?.consentFinancialProcessing) {
      return fail(
        "CONSENT_REQUIRED",
        "Please grant consent to process your financial statement data before importing.",
        403
      );
    }

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return fail("INVALID_FORM", "Expected multipart form data.", 400);
    }

    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File)) {
      return fail("MISSING_FILE", "Please attach a CSV, XLSX, or PDF file.", 400);
    }

    const rawPlatform = String(formData.get("sourcePlatform") ?? "OTHER");
    const parsedPlatform = sourcePlatformSchema.safeParse(rawPlatform);
    const sourcePlatform: SourcePlatform = parsedPlatform.success
      ? parsedPlatform.data
      : "OTHER";

    const arrayBuffer = await fileEntry.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const validation = validateImportFile({
      fileName: fileEntry.name,
      mimeType: fileEntry.type,
      buffer,
    });

    if (!validation.ok) {
      return fail(validation.code, validation.message, 400);
    }

    let parsed;
    try {
      parsed = await parseStatementFile({
        fileType: validation.fileType,
        buffer,
      });
    } catch (parseErr) {
      const msg =
        parseErr instanceof Error
          ? parseErr.message
          : "Unable to parse statement file.";
      return fail("PARSE_ERROR", msg, 400);
    }

    if (parsed.unsupportedPdfMessage) {
      return fail("UNSUPPORTED_PDF", parsed.unsupportedPdfMessage, 422);
    }

    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      return fail(
        "EMPTY_STATEMENT",
        "No tabular transaction rows were detected in this file.",
        400
      );
    }

    const suggestedMapping = suggestMappingFromHeaders(
      parsed.headers,
      sourcePlatform,
      parsed.activeSheet
    );

    const created = await prisma.transactionImport.create({
      data: {
        userId: sessionUser.id,
        fileName: validation.sanitizedFileName,
        fileType: validation.fileType,
        sourcePlatform,
        status: ImportStatus.PARSED,
        columnMapping: suggestedMapping as unknown as Prisma.InputJsonValue,
        totalRows: parsed.rows.length,
      },
    });

    const storage = getStorageProvider();
    await storage.putObject({
      key: buildImportStorageKey(sessionUser.id, created.id, validation.fileType),
      body: buffer,
      contentType: fileEntry.type || "application/octet-stream",
    });

    return ok(
      {
        importId: created.id,
        fileName: created.fileName,
        fileType: created.fileType,
        sourcePlatform: created.sourcePlatform,
        sheets: parsed.sheets ?? [],
        activeSheet: parsed.activeSheet ?? null,
        detectedHeaders: parsed.headers,
        suggestedMapping,
        totalRows: parsed.rows.length,
        sampleRows: parsed.rows.slice(0, 5),
        pdfBestEffort: Boolean(parsed.pdfBestEffort),
      },
      201
    );
  } catch {
    console.error("[POST /api/imports] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to process uploaded statement.", 500);
  }
}
