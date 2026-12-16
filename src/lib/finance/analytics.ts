import Decimal from "decimal.js";
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from "@/config/categories";
import type { Category, PaymentMethod, TransactionType } from "@/generated/prisma/enums";
import { computeTransactionSummary } from "@/lib/transactions/service";

export type Interval = "day" | "week" | "month";
export interface AnalyticsRow {
  amount: { toString(): string };
  transactionType: TransactionType;
  transactionDate: Date;
  category: Category;
  paymentMethod: PaymentMethod;
  description: string;
  isOwnAccountTransfer: boolean;
}

function bucket(date: Date, interval: Interval) {
  const day = new Date(date);
  if (interval === "week") day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
  return day.toISOString().slice(0, interval === "month" ? 7 : 10);
}

export function aggregateAnalytics(rows: AnalyticsRow[], interval: Interval) {
  const included = rows.filter(row => !row.isOwnAccountTransfer);
  const summary = computeTransactionSummary(included.map(row => ({...row, amount: row.amount.toString()})), included.length);
  const periods = new Map<string, { income: Decimal; expense: Decimal }>();
  const months = new Map<string, Decimal>();
  const categories = new Map<string, Decimal>();
  const methods = new Map<string, Decimal>();
  const merchants = new Map<string, Decimal>();
  let emi = new Decimal(0);
  function add(map: Map<string, Decimal>, label: string, amount: Decimal) {
    map.set(label, (map.get(label) ?? new Decimal(0)).plus(amount));
  }

  for (const row of included) {
    const amount = new Decimal(row.amount.toString());
    const label = bucket(row.transactionDate, interval);
    const period = periods.get(label) ?? { income: new Decimal(0), expense: new Decimal(0) };
    add(categories, CATEGORY_LABELS[row.category], amount);
    add(methods, PAYMENT_METHOD_LABELS[row.paymentMethod], amount);
    if (row.transactionType === "INCOME") {
      period.income = period.income.plus(amount);
    } else {
      period.expense = period.expense.plus(amount);
      add(months, bucket(row.transactionDate, "month"), amount);
      add(merchants, row.description.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-IN"), amount);
      if (row.category === "EMI") emi = emi.plus(amount);
    }
    periods.set(label, period);
  }

  const ranked = (map: Map<string, Decimal>) => [...map]
    .sort(([labelA, a], [labelB, b]) => b.comparedTo(a) || labelA.localeCompare(labelB))
    .map(([label, amount]) => ({ label, amount: amount.toFixed(2) }));
  return {
    summary: { ...summary, emi: emi.toFixed(2) },
    category: ranked(categories),
    "payment-methods": ranked(methods),
    merchants: ranked(merchants).slice(0, 5),
    trend: [...months].sort(([a], [b]) => a.localeCompare(b))
      .map(([label, amount]) => ({ label, amount: amount.toFixed(2) })),
    "income-vs-expense": [...periods].sort(([a], [b]) => a.localeCompare(b))
      .map(([label, values]) => ({ label, income: values.income.toFixed(2), expense: values.expense.toFixed(2) })),
  };
}

export type AnalyticsReport = ReturnType<typeof aggregateAnalytics>;

export function periodDelta(current: string, previous: string) {
  const base = new Decimal(previous);
  return base.isZero() ? null : new Decimal(current).minus(base).dividedBy(base.abs()).times(100).toNumber();
}
