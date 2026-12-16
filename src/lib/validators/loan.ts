import { z } from "zod";
import { EmploymentType } from "@/generated/prisma/enums";

export const emiInputSchema = z.object({
  principal: z.coerce
    .number()
    .positive("Loan amount must be greater than ₹0")
    .max(1_000_000_000, "Loan amount cannot exceed ₹100 Cr"),
  annualRate: z.coerce
    .number()
    .min(0, "Interest rate cannot be negative")
    .max(50, "Interest rate cannot exceed 50%"),
  tenureMonths: z.coerce
    .number()
    .int("Tenure must be a whole number of months")
    .min(1, "Tenure must be at least 1 month")
    .max(480, "Tenure cannot exceed 480 months (40 years)"),
});

export const eligibilityInputSchema = z.object({
  monthlyIncome: z.coerce
    .number()
    .positive("Monthly income must be greater than ₹0")
    .max(100_000_000),
  employmentType: z.nativeEnum(EmploymentType).optional(),
  existingMonthlyEmi: z.coerce.number().min(0).max(100_000_000).default(0),
  otherMonthlyObligations: z.coerce.number().min(0).max(100_000_000).default(0),
  desiredAmount: z.coerce.number().positive().max(1_000_000_000),
  annualRate: z.coerce.number().min(0).max(50),
  tenureMonths: z.coerce.number().int().min(1).max(480),
});

export const loanCompareSchema = z.object({
  scenarios: z
    .array(
      emiInputSchema.extend({
        label: z.string().trim().min(1).max(50),
      })
    )
    .min(2, "Provide at least 2 loan scenarios to compare")
    .max(4, "You can compare up to 4 loan scenarios"),
});

export const saveCalculationSchema = z.object({
  kind: z.enum(["EMI", "ELIGIBILITY", "COMPARISON"]),
  label: z.string().trim().max(80).optional(),
  inputs: z.record(z.string(), z.unknown()),
  results: z.record(z.string(), z.unknown()),
});

export type EmiInput = z.infer<typeof emiInputSchema>;
export type EligibilityInput = z.infer<typeof eligibilityInputSchema>;
export type LoanCompareInput = z.infer<typeof loanCompareSchema>;
export type SaveCalculationInput = z.infer<typeof saveCalculationSchema>;

