import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { aggregateAnalytics, periodDelta } from "@/lib/finance/analytics";
import { buildTransactionWhere } from "@/lib/transactions/filters";
import { transactionQuerySchema } from "@/lib/validators/transaction";

const date = z.preprocess(value => value === "" ? undefined : value, z.iso.date().optional());
export const analyticsQuery = transactionQuerySchema.extend({
  from: date,
  to: date,
  groupBy: z.enum(["day", "week", "month"]).default("day"),
}).superRefine(({ from, to, preset }, context) => {
  if (preset === "custom" && (!from || !to)) {
    context.addIssue({ code: "custom", path: ["from"], message: "Choose both dates for a custom range." });
  }
  if (from && to && from > to) {
    context.addIssue({ code: "custom", path: ["to"], message: "End date must follow the start date." });
  }
});

export async function getAnalytics(userId: string, query: z.output<typeof analyticsQuery>) {
  const where = { ...buildTransactionWhere(userId, query), isOwnAccountTransfer: false };
  const select = {
    amount: true, transactionType: true, transactionDate: true,
    category: true, paymentMethod: true, description: true, isOwnAccountTransfer: true,
  } as const;
  const range = where.transactionDate;
  const start = range && typeof range === "object" && "gte" in range && range.gte instanceof Date ? range.gte : undefined;
  const end = range && typeof range === "object" && "lte" in range && range.lte instanceof Date ? range.lte : undefined;
  const previousRange = start && end ? {
    gte: new Date(start.getTime() - (end.getTime() - start.getTime() + 1)),
    lt: start,
  } : undefined;
  if (previousRange && start && end && start.getUTCDate() === 1 &&
      end.getTime() + 1 === Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) {
    previousRange.gte = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1));
  }

  const [rows, previousRows] = await Promise.all([
    prisma.transaction.findMany({ where, select }),
    previousRange ? prisma.transaction.findMany({ where: { ...where, transactionDate: previousRange }, select }) : [],
  ]);
  const report = aggregateAnalytics(rows, query.groupBy);
  const previous = aggregateAnalytics(previousRows, query.groupBy).summary;
  return {
    ...report,
    delta: {
      income: periodDelta(report.summary.incomeTotal, previous.incomeTotal),
      expense: periodDelta(report.summary.expenseTotal, previous.expenseTotal),
      emi: periodDelta(report.summary.emi, previous.emi),
      cashFlow: periodDelta(report.summary.netCashFlow, previous.netCashFlow),
    },
  };
}
