import Decimal from "decimal.js";
import { ELIGIBILITY_RULES as rules } from "@/config/eligibility-rules";
import { eligibilityInputSchema, type EligibilityInput } from "@/lib/validators/loan";
import { emiFactor, fixed } from "./emi";

export function calculateAffordability(input: EligibilityInput) {
  const values = eligibilityInputSchema.parse(input);
  const income = new Decimal(values.monthlyIncome);
  const existing = new Decimal(values.existingMonthlyEmi).plus(values.otherMonthlyObligations);
  const factor = emiFactor(values.annualRate, values.tenureMonths);
  const newEmi = new Decimal(values.desiredAmount).mul(factor);
  const total = existing.plus(newEmi);
  const ratio = total.div(income).times(100);
  const remaining = income.minus(total);
  const buffer = income.times(rules.livingBuffer).div(100);
  const status = ratio.lte(rules.comfortable) ? "Comfortable"
    : ratio.lte(rules.moderate) ? "Moderate" : "High repayment burden";
  const maximum = Decimal.max(0, income.times(rules.comfortable).div(100).minus(existing)).div(factor);
  return {
    newEmi: fixed(newEmi), totalExistingEmi: fixed(existing), totalEmi: fixed(total),
    emiToIncomeRatio: fixed(ratio), remainingIncome: fixed(remaining), status,
    minimumLivingBuffer: fixed(buffer), belowLivingBuffer: remaining.lt(buffer),
    maximumAffordableLoan: maximum.toFixed(2, Decimal.ROUND_DOWN),
  };
}
