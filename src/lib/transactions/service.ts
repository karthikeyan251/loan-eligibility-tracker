import Decimal from "decimal.js";
import type { Prisma } from "@/generated/prisma/client";
import {
  Category,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";
import {
  importedTransactionCategoryPatchSchema,
  transactionUpdateSchema,
} from "@/lib/validators/transaction";

export interface TransactionDto {
  id: string;
  amount: string;
  transactionType: TransactionType;
  category: Category;
  paymentMethod: PaymentMethod;
  source: TransactionSource;
  description: string;
  transactionDate: string;
  isOwnAccountTransfer: boolean;
  importId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionSummaryDto {
  totalCount: number;
  incomeTotal: string;
  expenseTotal: string;
  netCashFlow: string;
}

export function serializeTransaction(row: {
  id: string;
  amount: Prisma.Decimal;
  transactionType: TransactionType;
  category: Category;
  paymentMethod: PaymentMethod;
  source: TransactionSource;
  description: string;
  transactionDate: Date;
  isOwnAccountTransfer: boolean;
  importId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): TransactionDto {
  return {
    id: row.id,
    amount: row.amount.toFixed(2),
    transactionType: row.transactionType,
    category: row.category,
    paymentMethod: row.paymentMethod,
    source: row.source,
    description: row.description,
    transactionDate: row.transactionDate.toISOString().slice(0, 10),
    isOwnAccountTransfer: row.isOwnAccountTransfer,
    importId: row.importId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function computeTransactionSummary(
  rows: Array<{
    amount: Prisma.Decimal | string | number;
    transactionType: TransactionType;
    isOwnAccountTransfer: boolean;
  }>,
  totalCount: number
): TransactionSummaryDto {
  let income = new Decimal(0);
  let expense = new Decimal(0);

  for (const row of rows) {
    if (row.isOwnAccountTransfer) continue;
    const amt = new Decimal(row.amount.toString());
    if (row.transactionType === TransactionType.INCOME) {
      income = income.plus(amt);
    } else {
      expense = expense.plus(amt);
    }
  }

  const net = income.minus(expense);

  return {
    totalCount,
    incomeTotal: income.toFixed(2),
    expenseTotal: expense.toFixed(2),
    netCashFlow: net.toFixed(2),
  };
}

export type PatchValidationResult =
  | {
      ok: true;
      data: Prisma.TransactionUpdateInput;
    }
  | {
      ok: false;
      code: "IMPORT_CATEGORY_ONLY" | "VALIDATION_ERROR";
      message: string;
      status: number;
    };

/**
 * Enforces the Phase 3 rule:
 * - MANUAL transactions can edit all editable fields.
 * - IMPORT / AGGREGATOR_DEMO transactions can ONLY edit `category`.
 */
export function validatePatchForSource(
  source: TransactionSource,
  rawBody: Record<string, unknown>
): PatchValidationResult {
  if (source !== TransactionSource.MANUAL) {
    const forbiddenKeys = Object.keys(rawBody).filter(
      (key) => key !== "category" && rawBody[key] !== undefined
    );
    if (forbiddenKeys.length > 0) {
      return {
        ok: false,
        code: "IMPORT_CATEGORY_ONLY",
        message:
          "Imported or synced transactions only allow changing the category.",
        status: 400,
      };
    }

    const parsed = importedTransactionCategoryPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid category.",
        status: 400,
      };
    }

    return {
      ok: true,
      data: { category: parsed.data.category },
    };
  }

  const parsed = transactionUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid transaction data.",
      status: 400,
    };
  }

  const v = parsed.data;
  const updateData: Prisma.TransactionUpdateInput = {};
  if (v.amount !== undefined) {
    updateData.amount = v.amount.toFixed(2);
  }
  if (v.transactionType !== undefined) {
    updateData.transactionType = v.transactionType;
  }
  if (v.category !== undefined) {
    updateData.category = v.category;
  }
  if (v.paymentMethod !== undefined) {
    updateData.paymentMethod = v.paymentMethod;
  }
  if (v.description !== undefined) {
    updateData.description = v.description;
  }
  if (v.transactionDate !== undefined) {
    updateData.transactionDate = new Date(
      `${v.transactionDate.slice(0, 10)}T12:00:00.000Z`
    );
  }
  if (v.isOwnAccountTransfer !== undefined) {
    updateData.isOwnAccountTransfer = v.isOwnAccountTransfer;
  }

  return { ok: true, data: updateData };
}
