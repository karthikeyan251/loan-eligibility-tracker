import type { Category, TransactionSource, TransactionType } from "@/generated/prisma/enums";
import {
  buildTransactionFingerprint,
  normalizeDescription,
} from "@/lib/transactions/fingerprint";
import type {
  DuplicateResolution,
  DuplicateStatus,
  FuzzyMatchInfo,
  NormalizedImportRow,
} from "@/lib/import/types";

export interface ExistingTransactionForDedupe {
  id: string;
  amount: string; // fixed 2 decimals
  transactionType: TransactionType;
  category: Category;
  source: TransactionSource;
  description: string;
  dateIso: string;
  fingerprint: string | null;
}

export interface DedupeResult {
  duplicateStatus: DuplicateStatus;
  duplicateReason?: string;
  fuzzyMatch?: FuzzyMatchInfo;
  defaultInclude: boolean;
  defaultResolution: DuplicateResolution;
}

export function computeTokenSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeDescription(a).split(" ").filter(Boolean));
  const tokensB = new Set(normalizeDescription(b).split(" ").filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) intersection += 1;
  }

  const union = new Set([...tokensA, ...tokensB]).size;
  return union === 0 ? 0 : intersection / union;
}

function daysApart(isoA: string, isoB: string): number {
  const a = new Date(`${isoA}T00:00:00Z`).getTime();
  const b = new Date(`${isoB}T00:00:00Z`).getTime();
  return Math.abs(a - b) / (24 * 60 * 60 * 1000);
}

export function detectDuplicates(params: {
  userId: string;
  rows: NormalizedImportRow[];
  existingTransactions: ExistingTransactionForDedupe[];
}): Map<number, DedupeResult> {
  const { userId, rows, existingTransactions } = params;
  const results = new Map<number, DedupeResult>();

  const existingFingerprints = new Set<string>();
  for (const tx of existingTransactions) {
    if (tx.fingerprint) {
      existingFingerprints.add(tx.fingerprint);
    }
    // Also index canonical un-salted fingerprint for exact comparison
    existingFingerprints.add(
      buildTransactionFingerprint({
        userId,
        dateIso: tx.dateIso,
        amount: tx.amount,
        type: tx.transactionType,
        description: tx.description,
      })
    );
  }

  const seenInFile = new Set<string>();
  const manualEntries = existingTransactions.filter(
    (tx) => tx.source === "MANUAL"
  );

  for (const row of rows) {
    const fp = buildTransactionFingerprint({
      userId,
      dateIso: row.dateIso,
      amount: row.amount,
      type: row.type,
      description: row.description,
    });

    if (existingFingerprints.has(fp)) {
      results.set(row.rowNumber, {
        duplicateStatus: "EXACT_DUPLICATE",
        duplicateReason: "Matches an already imported or recorded transaction",
        defaultInclude: false,
        defaultResolution: "SKIP",
      });
      continue;
    }

    if (seenInFile.has(fp)) {
      results.set(row.rowNumber, {
        duplicateStatus: "EXACT_DUPLICATE",
        duplicateReason: "Duplicate row within the same file",
        defaultInclude: false,
        defaultResolution: "SKIP",
      });
      continue;
    }
    seenInFile.add(fp);

    // Fuzzy match against MANUAL entries: same amount + type, date +/- 1 day, similarity >= 0.6
    let bestMatch: FuzzyMatchInfo | undefined;
    for (const manual of manualEntries) {
      if (
        manual.amount === row.amount &&
        manual.transactionType === row.type &&
        daysApart(manual.dateIso, row.dateIso) <= 1
      ) {
        const similarity = computeTokenSimilarity(
          manual.description,
          row.description
        );
        if (
          similarity >= 0.6 &&
          (!bestMatch || similarity > bestMatch.similarity)
        ) {
          bestMatch = {
            transactionId: manual.id,
            dateIso: manual.dateIso,
            amount: manual.amount,
            description: manual.description,
            category: manual.category,
            source: manual.source,
            similarity: Number(similarity.toFixed(2)),
          };
        }
      }
    }

    if (bestMatch) {
      results.set(row.rowNumber, {
        duplicateStatus: "POSSIBLE_DUPLICATE",
        duplicateReason: `Possible duplicate of manual entry (${Math.round(
          bestMatch.similarity * 100
        )}% match)`,
        fuzzyMatch: bestMatch,
        defaultInclude: false,
        defaultResolution: "SKIP",
      });
      continue;
    }

    results.set(row.rowNumber, {
      duplicateStatus: "NONE",
      defaultInclude: true,
      defaultResolution: "KEEP_BOTH",
    });
  }

  return results;
}
