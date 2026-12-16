import { resourceId } from "@/lib/validators/resource-id";
import type { NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { ImportStatus } from "@/generated/prisma/enums";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { buildImportStorageKey } from "@/lib/import/storage-key";
import { parseStatementFile } from "@/lib/import/parsers";
import { suggestMappingFromHeaders } from "@/lib/import/presets";
import type { SourcePlatform } from "@/lib/import/types";
import type { AllowedImportFileType } from "@/lib/import/validate";
import { getStorageProvider } from "@/lib/storage";
import { columnMappingSchema } from "@/lib/validators/import";

export async function PATCH(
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
    const existing = await prisma.transactionImport.findFirst({
      where: { id, userId: sessionUser.id },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Import record not found.", 404);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = columnMappingSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const mapping = parsed.data;
    const prevMapping = (existing.columnMapping ?? {}) as { sheetName?: string };

    // If XLSX sheet changed, re-parse that sheet and optionally re-suggest headers
    let detectedHeaders: string[] | undefined;
    let totalRows = existing.totalRows;
    let finalMapping = mapping;

    if (
      existing.fileType === "xlsx" &&
      mapping.sheetName &&
      mapping.sheetName !== prevMapping.sheetName
    ) {
      const storage = getStorageProvider();
      const buffer = await storage.getObject(
        buildImportStorageKey(sessionUser.id, existing.id, existing.fileType)
      );
      const reparsed = await parseStatementFile({
        fileType: existing.fileType as AllowedImportFileType,
        buffer,
        sheetName: mapping.sheetName,
      });
      detectedHeaders = reparsed.headers;
      totalRows = reparsed.rows.length;
      finalMapping = suggestMappingFromHeaders(
        reparsed.headers,
        existing.sourcePlatform as SourcePlatform,
        reparsed.activeSheet
      );
    }

    await prisma.transactionImport.update({
      where: { id: existing.id },
      data: {
        columnMapping: finalMapping as unknown as Prisma.InputJsonValue,
        totalRows,
        status: ImportStatus.REVIEWING,
      },
    });

    return ok({
      importId: existing.id,
      mapping: finalMapping,
      totalRows,
      ...(detectedHeaders ? { detectedHeaders } : {}),
    });
  } catch {
    console.error("[PATCH /api/imports/[id]/mapping] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to save column mapping.", 500);
  }
}
