import { z } from "zod";
import {
  Category,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";

export const transactionCreateSchema = z.object({
  amount: z
    .union([z.number(), z.string()])
    .transform((v) =>
      typeof v === "number" ? v : Number(v.trim().replace(/,/g, ""))
    )
    .refine((n) => Number.isFinite(n) && n > 0 && n <= 100_000_000, {
      message: "Amount must be greater than ₹0 and at most ₹10,00,00,000",
    }),
  transactionType: z.nativeEnum(TransactionType),
  category: z.nativeEnum(Category),
  paymentMethod: z.nativeEnum(PaymentMethod),
  description: z
    .string()
    .trim()
    .min(2, "Description must be at least 2 characters")
    .max(200, "Description must be at most 200 characters"),
  transactionDate: z
    .string()
    .min(1, "Transaction date is required")
    .refine((s) => !Number.isNaN(new Date(s).getTime()), {
      message: "Enter a valid transaction date",
    })
    .refine(
      (s) => {
        const dt = new Date(s);
        const endOfToday = new Date();
        endOfToday.setHours(23, 59, 59, 999);
        return dt.getTime() <= endOfToday.getTime();
      },
      { message: "Transaction date cannot be in the future" }
    ),
  isOwnAccountTransfer: z.boolean().optional().default(false),
});

export const transactionUpdateSchema = transactionCreateSchema.partial();

export const importedTransactionCategoryPatchSchema = z.object({
  category: z.nativeEnum(Category),
});

const emptyToUndefined = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (val) => (val === "" || val === null ? undefined : val),
    schema.optional()
  );

export const transactionQuerySchema = z.object({
  from: emptyToUndefined(z.string()),
  to: emptyToUndefined(z.string()),
  preset: emptyToUndefined(z.enum(["daily", "weekly", "monthly", "custom"])),
  category: emptyToUndefined(z.nativeEnum(Category)),
  paymentMethod: emptyToUndefined(z.nativeEnum(PaymentMethod)),
  type: emptyToUndefined(z.nativeEnum(TransactionType)),
  source: emptyToUndefined(z.nativeEnum(TransactionSource)),
  search: emptyToUndefined(z.string().trim().max(100)),
  export: emptyToUndefined(z.enum(["csv"])),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  sortBy: z.enum(["transactionDate", "amount", "category"]).default("transactionDate"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

export const bulkDeleteTransactionsSchema = z.object({
  ids: z
    .array(z.string().min(1))
    .min(1, "Select at least one transaction")
    .max(200, "Cannot delete more than 200 transactions at once"),
});

export type TransactionCreateInput = z.input<typeof transactionCreateSchema>;
export type TransactionUpdateInput = z.input<typeof transactionUpdateSchema>;
export type TransactionQueryInput = z.infer<typeof transactionQuerySchema>;

