import Decimal from "decimal.js";
import { fixed } from "@/lib/finance/emi";

type Row = { transactionDate: Date; amount: { toString(): string }; transactionType: "INCOME" | "EXPENSE"; category: string; description: string };

export function suggestedValues(rows: Row[], months: string[]) {
  const income = new Map(months.map(month => [month, new Decimal(0)]));
  const patterns = new Map<string, { amount: Decimal; months: Set<string>; categorized: boolean }>();
  let incomeCount = 0;

  for (const row of rows) {
    const month = row.transactionDate.toISOString().slice(0, 7);
    const total = income.get(month);
    if (!total) continue;
    const amount = new Decimal(row.amount.toString());
    if (row.transactionType === "INCOME") {
      if (["SALARY", "BUSINESS_INCOME", "FREELANCE_INCOME"].includes(row.category)) {
        income.set(month, total.plus(amount));
        incomeCount++;
      }
      continue;
    }
    const description = row.description.trim().toLowerCase().replace(/\s+/g, " ");
    const key = description + "|" + fixed(amount);
    const pattern = patterns.get(key) ?? { amount, months: new Set<string>(), categorized: false };
    pattern.months.add(month);
    pattern.categorized ||= row.category === "EMI";
    patterns.set(key, pattern);
  }

  const totals = [...income.values()].sort((a, b) => a.comparedTo(b));
  const recurring = [...patterns.values()].filter(item => item.categorized || item.months.size >= 2);
  return {
    income: incomeCount && totals.length === 3 ? fixed(totals[1]) : null,
    incomeCount,
    emi: recurring.length ? fixed(recurring.reduce((sum, row) => sum.plus(row.amount), new Decimal(0))) : null,
    emiCount: recurring.length,
  };
}
