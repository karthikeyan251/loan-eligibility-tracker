import { z } from "zod";
import {
  ApplicationStatus,
  DocumentStatus,
  LoanType,
} from "@/generated/prisma/enums";

export const applicationCreateSchema = z.object({
  loanType: z.nativeEnum(LoanType),
  lenderName: z
    .string()
    .trim()
    .min(2, "Lender name must be at least 2 characters")
    .max(100, "Lender name must be at most 100 characters"),
  requestedAmount: z.coerce
    .number()
    .positive("Requested amount must be greater than ₹0")
    .max(1_000_000_000, "Requested amount cannot exceed ₹100 Cr"),
  interestRate: z.coerce
    .number()
    .min(0, "Interest rate cannot be negative")
    .max(50, "Interest rate cannot exceed 50%"),
  tenureMonths: z.coerce
    .number()
    .int("Tenure must be a whole number of months")
    .min(1, "Tenure must be at least 1 month")
    .max(480, "Tenure cannot exceed 480 months"),
  applicationDate: z
    .string()
    .optional()
    .nullable()
    .refine(
      (val) => !val || !Number.isNaN(new Date(val).getTime()),
      "Enter a valid application date"
    ),
  applicationReference: z.string().trim().max(60).optional().nullable(),
});

export const applicationUpdateSchema = applicationCreateSchema.partial().extend({
  submit: z.boolean().optional(),
});

export const adminStatusUpdateSchema = z.object({
  status: z.nativeEnum(ApplicationStatus),
  comment: z
    .string()
    .trim()
    .min(3, "Review comment is required (minimum 3 characters)")
    .max(1000, "Review comment must be at most 1000 characters"),
});

export const adminDocumentVerifySchema = z.object({
  status: z.enum([DocumentStatus.VERIFIED, DocumentStatus.REJECTED]),
});

export type ApplicationCreateInput = z.infer<typeof applicationCreateSchema>;
export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;
export type AdminStatusUpdateInput = z.infer<typeof adminStatusUpdateSchema>;
export type AdminDocumentVerifyInput = z.infer<typeof adminDocumentVerifySchema>;

