import type { Prisma } from "@/generated/prisma/client";
import type { TransactionQueryInput } from "@/lib/validators/transaction";

export function resolveDateRange(query: {
  from?: string;
  to?: string;
  preset?: "daily" | "weekly" | "monthly" | "custom";
}): { gte?: Date; lte?: Date } {
  const now = new Date();

  if (query.preset === "daily") {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
    );
    const end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
    );
    return { gte: start, lte: end };
  }

  if (query.preset === "weekly") {
    const end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
    );
    const start = new Date(end.getTime() - 6 * 24 * 60 * 60 * 1000);
    start.setUTCHours(0, 0, 0, 0);
    return { gte: start, lte: end };
  }

  if (query.preset === "monthly") {
    const start = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0)
    );
    const end = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999)
    );
    return { gte: start, lte: end };
  }

  const range: { gte?: Date; lte?: Date } = {};
  if (query.from) {
    const fromDate = new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`);
    if (!Number.isNaN(fromDate.getTime())) {
      range.gte = fromDate;
    }
  }
  if (query.to) {
    const toDate = new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`);
    if (!Number.isNaN(toDate.getTime())) {
      range.lte = toDate;
    }
  }
  return range;
}

export function buildTransactionWhere(
  userId: string,
  query: TransactionQueryInput
): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId };

  const dateRange = resolveDateRange(query);
  if (dateRange.gte || dateRange.lte) {
    where.transactionDate = dateRange;
  }

  if (query.category) {
    where.category = query.category;
  }
  if (query.paymentMethod) {
    where.paymentMethod = query.paymentMethod;
  }
  if (query.type) {
    where.transactionType = query.type;
  }
  if (query.source) {
    where.source = query.source;
  }
  if (query.search) {
    where.description = {
      contains: query.search,
      mode: "insensitive",
    };
  }

  return where;
}

export function buildTransactionOrderBy(
  query: Pick<TransactionQueryInput, "sortBy" | "sortOrder">
): Prisma.TransactionOrderByWithRelationInput[] {
  const direction = query.sortOrder;
  switch (query.sortBy) {
    case "amount":
      return [{ amount: direction }, { transactionDate: "desc" }];
    case "category":
      return [{ category: direction }, { transactionDate: "desc" }];
    case "transactionDate":
    default:
      return [{ transactionDate: direction }, { createdAt: direction }];
  }
}

export function escapeCsvCell(value: string): string {
  const neutralized = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
