import { createHash } from "node:crypto";
import type { TransactionType } from "@/generated/prisma/enums";

export function normalizeDescription(description: string): string {
  return description
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildTransactionFingerprint(params: {
  userId: string;
  dateIso: string; // YYYY-MM-DD
  amount: string;  // fixed 2 decimals e.g. "1250.00"
  type: TransactionType;
  description: string;
  salt?: string;
}): string {
  const normalized = normalizeDescription(params.description);
  const raw = [
    params.userId,
    params.dateIso.slice(0, 10),
    params.amount,
    params.type,
    normalized,
    ...(params.salt ? [params.salt] : []),
  ].join("|");

  return createHash("sha256").update(raw).digest("hex");
}
