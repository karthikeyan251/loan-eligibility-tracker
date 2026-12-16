import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import {
  Category,
  ImportStatus,
  TransactionSource,
} from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { buildTransactionFingerprint } from "@/lib/transactions/fingerprint";
import type { ExistingTransactionForDedupe } from "@/lib/import/dedupe";
import type {
  DuplicateResolution,
  PreviewImportRow,
  RowError,
} from "@/lib/import/types";

export interface CommitRowDecision {
  rowNumber: number;
  include: boolean;
  category: Category;
  isOwnAccountTransfer: boolean;
  duplicateResolution: DuplicateResolution;
  matchedTransactionId?: string;
}

export async function loadExistingTransactionsForDedupe(
  userId: string
): Promise<ExistingTransactionForDedupe[]> {
  const rows = await prisma.transaction.findMany({
    where: { userId },
    select: {
      id: true,
      amount: true,
      transactionType: true,
      category: true,
      source: true,
      description: true,
      transactionDate: true,
      fingerprint: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    amount: row.amount.toFixed(2),
    transactionType: row.transactionType,
    category: row.category,
    source: row.source,
    description: row.description,
    dateIso: row.transactionDate.toISOString().slice(0, 10),
    fingerprint: row.fingerprint,
  }));
}

export async function commitImportRowsTransactionally(params: {
  userId: string;
  importId: string;
  source: TransactionSource;
  previewRows: PreviewImportRow[];
  decisions: CommitRowDecision[];
  parserErrors: RowError[];
}) {
  const { userId, importId, source, previewRows, decisions, parserErrors } =
    params;

  const decisionByRow = new Map(decisions.map((d) => [d.rowNumber, d]));
  const errorReport: Array<{ row: number; reason: string }> = parserErrors.map(
    (err) => ({
      row: err.rowNumber,
      reason: err.reason,
    })
  );

  let skippedDuplicates = 0;
  let skippedTransfers = 0;

  const toCreate: Prisma.TransactionCreateManyInput[] = [];
  const toMerge: Array<{ manualId: string; noteId: string }> = [];

  for (const row of previewRows) {
    const decision = decisionByRow.get(row.rowNumber);
    const include = decision ? decision.include : row.defaultInclude;
    const category = decision ? decision.category : row.suggestedCategory;
    const isOwnAccountTransfer = decision
      ? decision.isOwnAccountTransfer
      : row.isOwnAccountTransfer;
    const resolution = decision
      ? decision.duplicateResolution
      : row.defaultResolution;

    if (row.duplicateStatus === "EXACT_DUPLICATE") {
      skippedDuplicates += 1;
      errorReport.push({
        row: row.rowNumber,
        reason: row.duplicateReason ?? "Exact duplicate skipped",
      });
      continue;
    }

    if (row.duplicateStatus === "POSSIBLE_DUPLICATE") {
      if (resolution === "SKIP" || !include) {
        skippedDuplicates += 1;
        errorReport.push({
          row: row.rowNumber,
          reason: "Possible duplicate skipped by user",
        });
        continue;
      }
      if (resolution === "MERGE") {
        const manualId =
          decision?.matchedTransactionId ?? row.fuzzyMatch?.transactionId;
        if (manualId) {
          toMerge.push({ manualId, noteId: importId });
        }
        skippedDuplicates += 1;
        errorReport.push({
          row: row.rowNumber,
          reason: "Merged with existing manual entry",
        });
        continue;
      }
    }

    if (!include) {
      if (isOwnAccountTransfer) {
        skippedTransfers += 1;
        errorReport.push({
          row: row.rowNumber,
          reason: row.transferReason ?? "Excluded own-account transfer",
        });
      }
      continue;
    }

    if (isOwnAccountTransfer) {
      skippedTransfers += 1;
    }

    const salt =
      row.duplicateStatus === "POSSIBLE_DUPLICATE" && resolution === "KEEP_BOTH"
        ? randomUUID()
        : undefined;

    const fingerprint = buildTransactionFingerprint({
      userId,
      dateIso: row.dateIso,
      amount: row.amount,
      type: row.type,
      description: row.description,
      ...(salt ? { salt } : {}),
    });

    toCreate.push({
      userId,
      amount: new Prisma.Decimal(row.amount),
      transactionType: row.type,
      category,
      paymentMethod: row.paymentMethod,
      source,
      description: row.description,
      transactionDate: new Date(`${row.dateIso}T12:00:00.000Z`),
      isOwnAccountTransfer,
      fingerprint,
      possibleDuplicateOfId: row.fuzzyMatch?.transactionId ?? null,
      importId,
    });
  }

  return prisma.$transaction(async (tx) => {
    let importedRows = 0;
    if (toCreate.length > 0) {
      const created = await tx.transaction.createMany({
        data: toCreate,
        skipDuplicates: true,
      });
      importedRows = created.count;
    }

    for (const mergeItem of toMerge) {
      await tx.transaction.updateMany({
        where: { id: mergeItem.manualId, userId },
        data: { importId: mergeItem.noteId },
      });
    }

    const updatedImport = await tx.transactionImport.update({
      where: { id: importId },
      data: {
        status: ImportStatus.COMPLETED,
        importedRows,
        skippedDuplicates,
        skippedTransfers,
        failedRows: parserErrors.length,
        errorReport: errorReport.slice(0, 1000),
        completedAt: new Date(),
      },
    });

    return {
      importRecord: updatedImport,
      importedRows,
      skippedDuplicates,
      skippedTransfers,
      failedRows: parserErrors.length,
    };
  });
}
