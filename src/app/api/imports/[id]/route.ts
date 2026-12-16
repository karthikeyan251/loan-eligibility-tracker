import { z } from "zod";
import { resourceId } from "@/lib/validators/resource-id";
import { NextResponse, type NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { buildImportStorageKey } from "@/lib/import/storage-key";
import { getStorageProvider } from "@/lib/storage";
import { escapeCsvCell } from "@/lib/transactions/filters";

export async function GET(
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
    const record = await prisma.transactionImport.findFirst({
      where: { id, userId: sessionUser.id },
    });

    if (!record) {
      return fail("NOT_FOUND", "Import record not found.", 404);
    }

    if (request.nextUrl.searchParams.get("report") === "csv") {
      const reportRows = Array.isArray(record.errorReport)
        ? (record.errorReport as Array<{ row?: number; reason?: string }>)
        : [];
      const lines = [
        "Row,Reason",
        ...reportRows.map((r) =>
          [
            escapeCsvCell(String(r.row ?? "")),
            escapeCsvCell(String(r.reason ?? "")),
          ].join(",")
        ),
      ];
      return new NextResponse(lines.join("\r\n"), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="import-report-${record.id}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return ok({
      id: record.id,
      fileName: record.fileName,
      fileType: record.fileType,
      sourcePlatform: record.sourcePlatform,
      status: record.status,
      columnMapping: record.columnMapping,
      totalRows: record.totalRows,
      importedRows: record.importedRows,
      skippedDuplicates: record.skippedDuplicates,
      skippedTransfers: record.skippedTransfers,
      failedRows: record.failedRows,
      errorReport: record.errorReport,
      createdAt: record.createdAt.toISOString(),
      completedAt: record.completedAt ? record.completedAt.toISOString() : null,
    });
  } catch {
    console.error("[GET /api/imports/[id]] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to load import details.", 500);
  }
}

export async function DELETE(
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

    const mode = z.enum(["true", "false"]).optional().safeParse(
      request.nextUrl.searchParams.get("deleteTransactions") ?? undefined
    );
    if (!mode.success) {
      return fail("INVALID_QUERY", "deleteTransactions must be true or false.", 400);
    }
    const deleteTransactions = mode.data !== "false";

    const result = await prisma.$transaction(async (tx) => {
      let removedTransactions = 0;
      if (deleteTransactions) {
        const del = await tx.transaction.deleteMany({
          where: { importId: existing.id, userId: sessionUser.id },
        });
        removedTransactions = del.count;
      }

      await tx.transactionImport.delete({
        where: { id: existing.id },
      });

      return { removedTransactions };
    });

    const storage = getStorageProvider();
    await storage
      .deleteObject(
        buildImportStorageKey(sessionUser.id, existing.id, existing.fileType)
      )
      .catch(() => undefined);

    return ok({
      deletedImportId: existing.id,
      removedTransactions: result.removedTransactions,
    });
  } catch {
    console.error("[DELETE /api/imports/[id]] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to undo import.", 500);
  }
}
