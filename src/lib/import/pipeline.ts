import Decimal from "decimal.js";
import { TransactionType } from "@/generated/prisma/enums";
import { categorizeTransaction } from "@/lib/import/categorize";
import {
  detectDuplicates,
  type ExistingTransactionForDedupe,
} from "@/lib/import/dedupe";
import { normalizeImportRows } from "@/lib/import/normalize";
import { detectOwnAccountTransfers } from "@/lib/import/transfer";
import type {
  ColumnMappingConfig,
  ImportPreviewSummary,
  PreviewImportRow,
  RawParsedRow,
  RowError,
  SourcePlatform,
} from "@/lib/import/types";

export function runImportPreviewPipeline(params: {
  userId: string;
  userName?: string | null;
  platform: SourcePlatform;
  mapping: ColumnMappingConfig;
  rawRows: RawParsedRow[];
  existingTransactions: ExistingTransactionForDedupe[];
}): {
  rows: PreviewImportRow[];
  errors: RowError[];
  summary: ImportPreviewSummary;
  skippedStatusCount: number;
} {
  const { normalized, errors, skippedStatusCount } = normalizeImportRows({
    rows: params.rawRows,
    mapping: params.mapping,
    platform: params.platform,
  });

  const transferMap = detectOwnAccountTransfers(normalized, params.userName);
  const dedupeMap = detectDuplicates({
    userId: params.userId,
    rows: normalized,
    existingTransactions: params.existingTransactions,
  });

  let importableCount = 0;
  let exactDuplicatesCount = 0;
  let possibleDuplicatesCount = 0;
  let transfersCount = 0;
  let needsReviewCount = 0;
  let totalCredit = new Decimal(0);
  let totalDebit = new Decimal(0);

  const previewRows: PreviewImportRow[] = normalized.map((row) => {
    const cat = categorizeTransaction(row.description, row.type);
    const transfer = transferMap.get(row.rowNumber) ?? {
      isOwnAccountTransfer: false,
    };
    const dedupe = dedupeMap.get(row.rowNumber) ?? {
      duplicateStatus: "NONE" as const,
      defaultInclude: true,
      defaultResolution: "KEEP_BOTH" as const,
    };

    const isTransfer = transfer.isOwnAccountTransfer;
    const defaultInclude = dedupe.defaultInclude;

    if (dedupe.duplicateStatus === "EXACT_DUPLICATE") {
      exactDuplicatesCount += 1;
    } else if (dedupe.duplicateStatus === "POSSIBLE_DUPLICATE") {
      possibleDuplicatesCount += 1;
      needsReviewCount += 1;
    } else {
      importableCount += 1;
    }

    if (isTransfer) {
      transfersCount += 1;
    }
    if (cat.confidence === "low" && dedupe.duplicateStatus === "NONE") {
      needsReviewCount += 1;
    }

    if (defaultInclude && !isTransfer) {
      const amt = new Decimal(row.amount);
      if (row.type === TransactionType.INCOME) {
        totalCredit = totalCredit.plus(amt);
      } else {
        totalDebit = totalDebit.plus(amt);
      }
    }

    return {
      rowNumber: row.rowNumber,
      dateIso: row.dateIso,
      description: row.description,
      amount: row.amount,
      type: row.type,
      paymentMethod: row.paymentMethod,
      suggestedCategory: cat.category,
      confidence: cat.confidence,
      matchedRule: cat.matchedRule,
      isOwnAccountTransfer: isTransfer,
      transferReason: transfer.transferReason,
      duplicateStatus: dedupe.duplicateStatus,
      duplicateReason: dedupe.duplicateReason,
      fuzzyMatch: dedupe.fuzzyMatch,
      defaultInclude,
      defaultResolution: dedupe.defaultResolution,
    };
  });

  return {
    rows: previewRows,
    errors,
    skippedStatusCount,
    summary: {
      totalParsed: params.rawRows.length,
      importableCount,
      exactDuplicatesCount,
      possibleDuplicatesCount,
      transfersCount,
      errorCount: errors.length,
      needsReviewCount,
      totalCredit: totalCredit.toFixed(2),
      totalDebit: totalDebit.toFixed(2),
    },
  };
}
