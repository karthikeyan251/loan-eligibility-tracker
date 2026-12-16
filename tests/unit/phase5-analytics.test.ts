import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import { aggregateAnalytics, periodDelta, type AnalyticsRow } from "@/lib/finance/analytics";
import { computeTransactionSummary } from "@/lib/transactions/service";

const payment = (amount: string, category: AnalyticsRow["category"], details: Partial<AnalyticsRow> = {}): AnalyticsRow => ({
  amount,
  category,
  description: "Vendor",
  transactionDate: new Date("2026-12-07T12:00:00Z"),
  transactionType: "EXPENSE",
  paymentMethod: "UPI",
  isOwnAccountTransfer: false,
  ...details,
});

describe("analytics transaction reconciliation", () => {
  it("matches transaction totals across periods and excludes own-account transfers", () => {
    const rows = [
      payment("10.10", "FOOD"),
      payment("0.20", "FOOD", { description: " vendor " }),
      payment("200.20", "EMI", { paymentMethod: "BANK_TRANSFER" }),
      payment("900.25", "SALARY", { transactionType: "INCOME" }),
      payment("500.00", "OTHER", { isOwnAccountTransfer: true }),
    ];
    const expected = computeTransactionSummary(rows.map(row => ({...row, amount: row.amount.toString()})), rows.length);
    const sum = (values: string[]) => values.reduce((total, value) => total.plus(value), new Decimal(0)).toFixed(2);
    for (const interval of ["day", "week", "month"] as const) {
      const report = aggregateAnalytics(rows, interval);
      expect(report.summary).toMatchObject({
        incomeTotal: expected.incomeTotal, expenseTotal: expected.expenseTotal, netCashFlow: expected.netCashFlow,
        totalCount: 4, emi: "200.20",
      });
      expect(sum(report["income-vs-expense"].map(row => row.income))).toBe(expected.incomeTotal);
      expect(sum(report["income-vs-expense"].map(row => row.expense))).toBe(expected.expenseTotal);
      expect(sum(report.trend.map(row => row.amount))).toBe(expected.expenseTotal);
      expect(sum(report.merchants.map(row => row.amount))).toBe(expected.expenseTotal);
      const gross = sum([expected.incomeTotal, expected.expenseTotal]);
      expect(sum(report.category.map(row => row.amount))).toBe(gross);
      expect(sum(report["payment-methods"].map(row => row.amount))).toBe(gross);
    }
  });

  it("uses Monday buckets across calendar years and leaves zero-base deltas undefined", () => {
    const report = aggregateAnalytics([
      payment("1", "FOOD", { transactionDate: new Date("2027-01-01T12:00:00Z") }),
    ], "week");
    expect(report["income-vs-expense"][0].label).toBe("2026-12-28");
    expect(periodDelta("15.00", "10.00")).toBe(50);
    expect(periodDelta("2.00", "-2.00")).toBe(200);
    expect(periodDelta("1.00", "0.00")).toBeNull();
  });
});
