import { z } from "zod";
import { EmploymentType } from "@/generated/prisma/enums";

const optionalTrimmedString = (max: number) =>
  z
    .union([z.string().trim().max(max), z.literal(""), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== "string" || val.trim() === "") return null;
      return val.trim();
    });

const nonNegativeMoneyField = (label: string, max = 100_000_000) =>
  z
    .union([z.number(), z.string()])
    .transform((val) => {
      if (typeof val === "number") return val;
      const trimmed = val.trim().replace(/,/g, "");
      if (trimmed === "") return NaN;
      return Number(trimmed);
    })
    .refine((num) => Number.isFinite(num) && num >= 0 && num <= max, {
      message: `${label} must be between ₹0 and ₹${max.toLocaleString("en-IN")}`,
    });

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(80, "Full name must be at most 80 characters"),
  phone: z
    .union([z.string().trim(), z.literal(""), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== "string" || val.trim() === "") return null;
      return val.trim();
    })
    .refine((val) => val === null || /^(\+91[\s-]?)?[6-9]\d{9}$/.test(val), {
      message: "Enter a valid 10-digit Indian mobile number",
    }),
  dateOfBirth: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (!val || val.trim() === "") return null;
      return val.trim();
    })
    .refine(
      (val) => {
        if (val === null) return true;
        const parsed = new Date(val);
        if (Number.isNaN(parsed.getTime())) return false;
        const now = new Date();
        const ageYears =
          (now.getTime() - parsed.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
        return ageYears >= 18 && ageYears <= 100;
      },
      { message: "Date of birth must represent an age between 18 and 100 years" }
    ),
  city: optionalTrimmedString(80),
  employmentType: z
    .union([z.nativeEnum(EmploymentType), z.literal(""), z.null(), z.undefined()])
    .transform((val) => (val === "" || val === undefined ? null : val)),
  employerName: optionalTrimmedString(120),
  monthlyIncome: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (val === null || val === undefined) return null;
      if (typeof val === "string" && val.trim() === "") return null;
      const num =
        typeof val === "number" ? val : Number(val.trim().replace(/,/g, ""));
      return num;
    })
    .refine(
      (val) =>
        val === null || (Number.isFinite(val) && val >= 0 && val <= 100_000_000),
      { message: "Monthly income must be between ₹0 and ₹10,00,00,000" }
    ),
  existingMonthlyEmi: nonNegativeMoneyField("Existing monthly EMI"),
  otherMonthlyObligations: nonNegativeMoneyField("Other monthly obligations"),
});

export const consentUpdateSchema = z.object({
  consentFinancialProcessing: z.boolean(),
});

export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;
export type ProfileUpdateParsed = z.output<typeof profileUpdateSchema>;
export type ConsentUpdateInput = z.infer<typeof consentUpdateSchema>;

