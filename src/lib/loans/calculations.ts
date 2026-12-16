import Decimal from "decimal.js";
import { z } from "zod";
import { emiInputSchema, eligibilityInputSchema, loanCompareSchema } from "@/lib/validators/loan";
import { calculateEmi } from "@/lib/finance/emi";
import { amortize, annualSchedule } from "@/lib/finance/amortization";
import { calculateAffordability } from "@/lib/finance/affordability";

export const confirmedEligibilitySchema = eligibilityInputSchema.extend({
  confirmIncome: z.literal(true),
  confirmEmi: z.literal(true),
});

const label = z.string().trim().max(80).optional();
export const calculationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("EMI"), label, inputs: emiInputSchema }),
  z.object({ kind: z.literal("ELIGIBILITY"), label, inputs: confirmedEligibilitySchema }),
  z.object({ kind: z.literal("COMPARISON"), label, inputs: loanCompareSchema }),
]);

export function calculateComparison({ scenarios }: z.output<typeof loanCompareSchema>) {
  const start = new Date();
  const results = scenarios.map(input => ({
    label: input.label, ...calculateEmi(input),
    balances: amortize(input, start).map(({ month, closing }) => ({ month, closing })),
  }));
  const lowestEmi = Decimal.min(...results.map(row => row.emi));
  const lowestInterest = Decimal.min(...results.map(row => row.totalInterest));
  return results.map(row => ({
    ...row, lowestEmi: lowestEmi.eq(row.emi), lowestInterest: lowestInterest.eq(row.totalInterest),
  }));
}

export function emiReport(input: z.output<typeof emiInputSchema>) {
  const monthly = amortize(input);
  return { ...calculateEmi(input), monthly, yearly: annualSchedule(monthly) };
}

export function calculationResults(calculation: z.output<typeof calculationSchema>) {
  switch (calculation.kind) {
    case "EMI": return calculateEmi(calculation.inputs);
    case "ELIGIBILITY": return calculateAffordability(calculation.inputs);
    case "COMPARISON": return calculateComparison(calculation.inputs).map(
      ({ label, emi, totalInterest, totalPayment, interestPercentOfTotal }) =>
        ({ label, emi, totalInterest, totalPayment, interestPercentOfTotal })
    );
  }
}
