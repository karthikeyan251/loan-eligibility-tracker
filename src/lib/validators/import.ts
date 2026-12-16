import { z } from "zod";
import { Category } from "@/generated/prisma/enums";

export const sourcePlatformSchema = z.enum([
  "GOOGLE_PAY",
  "PHONEPE",
  "BHIM",
  "PAYTM",
  "BANK",
  "OTHER",
]);

export const columnMappingSchema = z.object({
  sheetName: z.string().optional(),
  dateColumn: z.string().min(1, "Date column is required"),
  descriptionColumn: z.string().min(1, "Description column is required"),
  amountStyle: z.enum([
    "single_signed",
    "separate_debit_credit",
    "amount_with_type",
  ]),
  amountColumn: z.string().optional(),
  debitColumn: z.string().optional(),
  creditColumn: z.string().optional(),
  typeColumn: z.string().optional(),
  statusColumn: z.string().optional(),
  dateFormat: z.enum([
    "AUTO",
    "DD/MM/YYYY",
    "MM/DD/YYYY",
    "YYYY-MM-DD",
    "DD-MMM-YYYY",
  ]),
});

export const importCommitRowSchema = z.object({
  rowNumber: z.number().int().positive(),
  include: z.boolean(),
  category: z.nativeEnum(Category),
  isOwnAccountTransfer: z.boolean(),
  duplicateResolution: z.enum(["SKIP", "KEEP_BOTH", "MERGE"]),
  matchedTransactionId: z.string().optional(),
});

export const importCommitSchema = z.object({
  rows: z.array(importCommitRowSchema).max(20_000),
});

export const mappingPresetCreateSchema = z.object({
  name: z.string().trim().min(2, "Preset name is required").max(60),
  sourcePlatform: sourcePlatformSchema,
  mapping: columnMappingSchema,
});
