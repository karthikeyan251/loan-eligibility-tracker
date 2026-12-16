import type { NextRequest } from "next/server";
import { z } from "zod";
import { ImportStatus, TransactionSource } from "@/generated/prisma/enums";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { mockAggregatorProvider } from "@/lib/aggregator/mock-provider";
import {
  commitImportRowsTransactionally,
  loadExistingTransactionsForDedupe,
} from "@/lib/import/commit";
import { runImportPreviewPipeline } from "@/lib/import/pipeline";
import type { ColumnMappingConfig } from "@/lib/import/types";

const syncSchema = z.object({
  providerId: z.string().min(1),
  consentId: z.string().min(1),
});

// DEMO-ONLY: Syncs fictional mock transactions through the real normalization & dedupe pipeline.
export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = syncSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const rawRows = await mockAggregatorProvider.fetchTransactions({
      userId: sessionUser.id,
      providerId: parsed.data.providerId,
      consentId: parsed.data.consentId,
    });

    const mapping: ColumnMappingConfig = {
      dateColumn: "Date",
      descriptionColumn: "Narration",
      amountStyle: "separate_debit_credit",
      debitColumn: "Debit",
      creditColumn: "Credit",
      statusColumn: "Status",
      dateFormat: "YYYY-MM-DD",
    };

    const existingTransactions = await loadExistingTransactionsForDedupe(
      sessionUser.id
    );

    const preview = runImportPreviewPipeline({
      userId: sessionUser.id,
      userName: sessionUser.name,
      platform: "BANK",
      mapping,
      rawRows,
      existingTransactions,
    });

    const importRecord = await prisma.transactionImport.create({
      data: {
        userId: sessionUser.id,
        fileName: `aa-demo-${parsed.data.providerId}.json`,
        fileType: "csv",
        sourcePlatform: "BANK",
        status: ImportStatus.REVIEWING,
        totalRows: rawRows.length,
      },
    });

    const decisions = preview.rows.map((r) => ({
      rowNumber: r.rowNumber,
      include: r.defaultInclude,
      category: r.suggestedCategory,
      isOwnAccountTransfer: r.isOwnAccountTransfer,
      duplicateResolution: r.defaultResolution,
      matchedTransactionId: r.fuzzyMatch?.transactionId,
    }));

    const committed = await commitImportRowsTransactionally({
      userId: sessionUser.id,
      importId: importRecord.id,
      source: TransactionSource.AGGREGATOR_DEMO,
      previewRows: preview.rows,
      decisions,
      parserErrors: preview.errors,
    });

    return ok({
      isDemo: true,
      importId: importRecord.id,
      totalRows: rawRows.length,
      importedRows: committed.importedRows,
      skippedDuplicates: committed.skippedDuplicates,
      skippedTransfers: committed.skippedTransfers,
      summary: preview.summary,
    });
  } catch {
    console.error("[POST /api/aggregator/sync] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to run demo bank sync.", 500);
  }
}
