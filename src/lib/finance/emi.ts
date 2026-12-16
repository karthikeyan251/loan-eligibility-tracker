import Decimal from "decimal.js";
import { emiInputSchema, type EmiInput } from "@/lib/validators/loan";

export function fixed(value: Decimal) {
  return value.toFixed(2, Decimal.ROUND_HALF_UP);
}

export function emiFactor(annualRate: number, tenureMonths: number) {
  const rate = new Decimal(annualRate).div(1200);
  const growth = rate.plus(1).pow(tenureMonths);
  if (growth.eq(1)) return new Decimal(1).div(tenureMonths);
  return rate.mul(growth).div(growth.minus(1));
}

export function calculateEmi(input: EmiInput) {
  const { principal, annualRate, tenureMonths } = emiInputSchema.parse(input);
  const amount = new Decimal(principal);
  const emi = amount.mul(emiFactor(annualRate, tenureMonths));
  const total = annualRate === 0 ? amount : emi.mul(tenureMonths);
  const interest = total.minus(amount);
  return {
    emi: fixed(emi),
    totalInterest: fixed(interest),
    totalPayment: fixed(total),
    interestPercentOfTotal: fixed(interest.div(total).mul(100)),
  };
}
