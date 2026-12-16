import Decimal from "decimal.js";
import { describe, expect, it } from "vitest";
import { calculateEmi } from "@/lib/finance/emi";
import { amortize, annualSchedule } from "@/lib/finance/amortization";
import { calculateAffordability } from "@/lib/finance/affordability";
import { calculationResults, calculationSchema, calculateComparison, confirmedEligibilitySchema } from "@/lib/loans/calculations";
import { suggestedValues } from "@/lib/loans/suggestions";

const example = { principal: 1000000, annualRate: 10, tenureMonths: 60 };
const profile = { monthlyIncome: 50000, existingMonthlyEmi: 10000, otherMonthlyObligations: 5000, desiredAmount: 60000, annualRate: 0, tenureMonths: 12 };

describe("Phase 6 finance", () => {
  it("matches the known EMI fixture and validates the supported ranges", () => {
    expect(calculateEmi(example)).toEqual({
      emi: "21247.04", totalInterest: "274822.68", totalPayment: "1274822.68", interestPercentOfTotal: "21.56",
    });
    expect(() => calculateEmi({ ...example, tenureMonths: 481 })).toThrow();
    expect(() => calculateEmi({ ...example, annualRate: -1 })).toThrow();
    expect(() => calculateEmi({ ...example, principal: 0 })).toThrow();
    expect(calculateEmi({ principal: 1200, annualRate: 12, tenureMonths: 1 }).totalPayment).toBe("1212.00");
  });

  it("reconciles payment, principal, interest and yearly totals at zero and nonzero rates", () => {
    const sum = (amounts: string[]) => amounts.reduce((total, value) => total.plus(value), new Decimal(0)).toFixed(2);
    for (const input of [example, { principal: 100, annualRate: 0, tenureMonths: 3 }, { principal: 0.01, annualRate: 30, tenureMonths: 480 }]) {
      const schedule = amortize(input, new Date("2025-01-31T00:00:00Z"));
      const yearly = annualSchedule(schedule);
      const result = calculateEmi(input);
      expect(schedule[0].date).toBe("2025-02-28");
      expect(schedule.at(-1)?.closing).toBe("0.00");
      expect(sum(schedule.map(row => row.principalPaid))).toBe(input.principal.toFixed(2));
      expect(sum(schedule.map(row => row.interestPaid))).toBe(result.totalInterest);
      expect(sum(yearly.map(row => row.emi))).toBe(result.totalPayment);
      expect(schedule.every(row => new Decimal(row.interestPaid).gte(0))).toBe(true);
    }
  });

  it("classifies 40% and 55% inclusively and floors the maximum loan", () => {
    expect(calculateAffordability(profile)).toMatchObject({
      status: "Comfortable", newEmi: "5000.00", emiToIncomeRatio: "40.00", maximumAffordableLoan: "60000.00",
    });
    expect(calculateAffordability({ ...profile, desiredAmount: 150000 }).status).toBe("Moderate");
    expect(calculateAffordability({ ...profile, desiredAmount: 150001 }).status).toBe("High repayment burden");
    expect(calculateAffordability({ ...profile, existingMonthlyEmi: 45000 })).toMatchObject({ belowLivingBuffer: true, maximumAffordableLoan: "0.00" });
    expect(confirmedEligibilitySchema.safeParse({ ...profile, confirmIncome: true, confirmEmi: false }).success).toBe(false);
  });

  it("recomputes saved results and identifies comparison ties", () => {
    const parsed = calculationSchema.parse({ kind: "EMI", inputs: example, results: { emi: "0.00" } });
    expect(calculationResults(parsed)).toMatchObject({ emi: "21247.04" });
    const rows = calculateComparison({ scenarios: [
      { ...example, label: "A" }, { ...example, label: "B" }, { ...example, label: "C", tenureMonths: 120 },
    ] });
    expect(rows.map(row => row.lowestInterest)).toEqual([true, true, false]);
    expect(rows.map(row => row.lowestEmi)).toEqual([false, false, true]);
  });

  it("suggests monthly income and recurring debits without treating all credits as salary", () => {
    const row = (month: string, amount: string, category: string, transactionType: "INCOME" | "EXPENSE", description: string) =>
      ({ transactionDate: new Date(month + "-15"), amount, category, transactionType, description });
    expect(suggestedValues([
      row("2026-09", "1000", "SALARY", "INCOME", "Employer"),
      row("2026-10", "1500", "BUSINESS_INCOME", "INCOME", "Client"),
      row("2026-11", "1200", "SALARY", "INCOME", "Employer"),
      row("2026-11", "9999", "OTHER", "INCOME", "Gift"),
      row("2026-10", "100", "OTHER", "EXPENSE", "Loan debit"),
      row("2026-11", "100", "OTHER", "EXPENSE", "Loan debit"),
      row("2026-11", "50", "EMI", "EXPENSE", "Car"),
    ], ["2026-09", "2026-10", "2026-11"])).toEqual({ income: "1200.00", incomeCount: 3, emi: "150.00", emiCount: 2 });
  });
});
