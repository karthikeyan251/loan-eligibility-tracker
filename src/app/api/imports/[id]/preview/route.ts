import { resourceId } from "@/lib/validators/resource-id";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { buildImportStorageKey } from "@/lib/import/storage-key";
import { loadExistingTransactionsForDedupe } from "@/lib/import/commit";
import { parseStatementFile } from "@/lib/import/parsers";
import { runImportPreviewPipeline } from "@/lib/import/pipeline";
import type { ColumnMappingConfig, SourcePlatform } from "@/lib/import/types";
import type { AllowedImportFileType } from "@/lib/import/validate";
import { getStorageProvider } from "@/lib/storage";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const parsedId = resourceId.safeParse((await context.params).id);
    if (!parsedId.success) return fail("NOT_FOUND", "Import record not found.", 404);
    const id = parsedId.data;
    const importRecord = await prisma.transactionImport.findFirst({
      where: { id, userId: sessionUser.id },
    });

    if (!importRecord) {
      return fail("NOT_FOUND", "Import record not found.", 404);
    }

    const mapping = importRecord.columnMapping as ColumnMappingConfig | null;
    if (!mapping || !mapping.dateColumn || !mapping.descriptionColumn) {
      return fail(
        "MAPPING_REQUIRED",
        "Please configure column mapping before previewing.",
        400
      );
    }

    const storage = getStorageProvider();
    let buffer: Buffer;
    try {
      buffer = await storage.getObject(
        buildImportStorageKey(
          sessionUser.id,
          importRecord.id,
          importRecord.fileType
        )
      );
    } catch {
      return fail(
        "SOURCE_FILE_MISSING",
        "The temporary uploaded file is no longer available. Please upload again.",
        410
      );
    }

    const parsed = await parseStatementFile({
      fileType: importRecord.fileType as AllowedImportFileType,
      buffer,
      sheetName: mapping.sheetName,
    });

    const existingTransactions = await loadExistingTransactionsForDedupe(
      sessionUser.id
    );

    const preview = runImportPreviewPipeline({
      userId: sessionUser.id,
      userName: sessionUser.name,
      platform: importRecord.sourcePlatform as SourcePlatform,
      mapping,
      rawRows: parsed.rows,
      existingTransactions,
    });

    return ok({
      importId: importRecord.id,
      fileName: importRecord.fileName,
      fileType: importRecord.fileType,
      sourcePlatform: importRecord.sourcePlatform,
      status: importRecord.status,
      mapping,
      summary: preview.summary,
      rows: preview.rows,
      errors: preview.errors,
    });
  } catch {
    console.error("[GET /api/imports/[id]/preview] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to build import preview.", 500);
  }
}
