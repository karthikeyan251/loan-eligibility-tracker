import { TransactionType } from "@/generated/prisma/enums";
import type { NormalizedImportRow } from "@/lib/import/types";

const TRANSFER_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bself\b/i, reason: "Self transfer keyword" },
  { pattern: /\bown\s*account\b/i, reason: "Own-account keyword" },
  { pattern: /\b(to|from)\s+savings\b/i, reason: "Savings account transfer" },
  { pattern: /\bcredit\s*card\s*(bill|payment)\b/i, reason: "Credit card payment" },
  { pattern: /\bcc\s*(bill|payment)\b/i, reason: "Credit card payment" },
  { pattern: /\bwallet\s*(top[-\s]?up|load|reload)\b/i, reason: "Wallet top-up" },
  { pattern: /\binternal\s*transfer\b/i, reason: "Internal transfer" },
];

export interface TransferDetectionResult {
  isOwnAccountTransfer: boolean;
  transferReason?: string;
}

function dayDiff(isoA: string, isoB: string): number {
  const a = new Date(`${isoA}T00:00:00Z`).getTime();
  const b = new Date(`${isoB}T00:00:00Z`).getTime();
  return Math.abs(a - b) / (24 * 60 * 60 * 1000);
}

export function detectOwnAccountTransfers(
  rows: NormalizedImportRow[],
  userName?: string | null
): Map<number, TransferDetectionResult> {
  const results = new Map<number, TransferDetectionResult>();
  const nameTokens = (userName ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((tok) => tok.length >= 4);

  // 1. Description patterns + user's own full name match
  for (const row of rows) {
    const descLower = row.description.toLowerCase();
    const matchedPattern = TRANSFER_PATTERNS.find((p) =>
      p.pattern.test(row.description)
    );
    if (matchedPattern) {
      results.set(row.rowNumber, {
        isOwnAccountTransfer: true,
        transferReason: matchedPattern.reason,
      });
      continue;
    }

    if (
      nameTokens.length >= 2 &&
      nameTokens.every((token) => descLower.includes(token))
    ) {
      results.set(row.rowNumber, {
        isOwnAccountTransfer: true,
        transferReason: "Matches account holder name",
      });
    }
  }

  // 2. Paired equal-amount debit/credit within 2 days inside the batch
  const usedIndices = new Set<number>();
  for (let i = 0; i < rows.length; i += 1) {
    if (usedIndices.has(i)) continue;
    const rowA = rows[i]!;
    for (let j = i + 1; j < rows.length; j += 1) {
      if (usedIndices.has(j)) continue;
      const rowB = rows[j]!;
      if (
        rowA.amount === rowB.amount &&
        rowA.type !== rowB.type &&
        dayDiff(rowA.dateIso, rowB.dateIso) <= 2
      ) {
        // Confirm at least one looks transfer-like or generic bank transfer
        const combined = `${rowA.description} ${rowB.description}`.toLowerCase();
        if (
          /\b(transfer|neft|imps|rtgs|upi|bank|savings|account|self)\b/.test(
            combined
          )
        ) {
          usedIndices.add(i);
          usedIndices.add(j);
          if (!results.has(rowA.rowNumber)) {
            results.set(rowA.rowNumber, {
              isOwnAccountTransfer: true,
              transferReason: `Paired matching ${
                rowA.type === TransactionType.EXPENSE ? "debit/credit" : "credit/debit"
              } within 2 days`,
            });
          }
          if (!results.has(rowB.rowNumber)) {
            results.set(rowB.rowNumber, {
              isOwnAccountTransfer: true,
              transferReason: `Paired matching ${
                rowB.type === TransactionType.EXPENSE ? "debit/credit" : "credit/debit"
              } within 2 days`,
            });
          }
          break;
        }
      }
    }
  }

  return results;
}
