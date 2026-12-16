import { resourceId } from "@/lib/validators/resource-id";
import type { NextRequest } from "next/server";
import { ImportStatus, TransactionSource } from "@/generated/prisma/enums";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { buildImportStorageKey } from "@/lib/import/storage-key";
import {
  commitImportRowsTransactionally,
  loadExistingTransactionsForDedupe,
} from "@/lib/import/commit";
import { parseStatementFile } from "@/lib/import/parsers";
import { runImportPreviewPipeline } from "@/lib/import/pipeline";
import type { ColumnMappingConfig, SourcePlatform } from "@/lib/import/types";
import type { AllowedImportFileType } from "@/lib/import/validate";
import { getStorageProvider } from "@/lib/storage";
import { importCommitSchema } from "@/lib/validators/import";

export async function POST(
  request: NextRequest,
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

    if (importRecord.status === ImportStatus.COMPLETED) {
      return fail(
        "ALREADY_COMMITTED",
        "This import has already been committed.",
        409
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsedBody = importCommitSchema.safeParse(body);
    if (!parsedBody.success) {
      return zodErrorResponse(parsedBody.error);
    }

    const mapping = importRecord.columnMapping as ColumnMappingConfig | null;
    if (!mapping) {
      return fail("MAPPING_REQUIRED", "Column mapping is missing.", 400);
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
        "Uploaded source file is missing. Please upload again.",
        410
      );
    }

    const parsedFile = await parseStatementFile({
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
      rawRows: parsedFile.rows,
      existingTransactions,
    });

    const committed = await commitImportRowsTransactionally({
      userId: sessionUser.id,
      importId: importRecord.id,
      source: TransactionSource.IMPORT,
      previewRows: preview.rows,
      decisions: parsedBody.data.rows,
      parserErrors: preview.errors,
    });

    await storage
      .deleteObject(
        buildImportStorageKey(
          sessionUser.id,
          importRecord.id,
          importRecord.fileType
        )
      )
      .catch(() => undefined);

    return ok({
      importId: importRecord.id,
      importedRows: committed.importedRows,
      skippedDuplicates: committed.skippedDuplicates,
      skippedTransfers: committed.skippedTransfers,
      failedRows: committed.failedRows,
      status: committed.importRecord.status,
    });
  } catch {
    console.error("[POST /api/imports/[id]/commit] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to commit imported transactions.", 500);
  }
}
