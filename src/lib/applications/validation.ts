import { z } from "zod";
import { ApplicationStatus, DocumentStatus, DocumentType, LoanType } from "@/generated/prisma/enums";
import { applicationCreateSchema } from "@/lib/validators/application";

export { resourceId } from "@/lib/validators/resource-id";
export const applicationFields = applicationCreateSchema.extend({
  requestedAmount: z.union([z.number(), z.string().trim().regex(/^\d+(\.\d{1,2})?$/)])
    .transform(Number).pipe(z.number().min(.01, "Enter at least INR 0.01.").max(1_000_000_000)),
  interestRate: z.union([z.number(), z.string().trim().regex(/^\d+(\.\d{1,2})?$/)])
    .transform(Number).pipe(z.number().min(0).max(50)),
  applicationDate: z.iso.date().optional().nullable(),
}).strict();

export const applicationPatch = applicationFields.partial().extend({
  submit: z.literal(true).optional(),
  acknowledgeMissingDocuments: z.boolean().optional(),
}).refine(input => Object.keys(input).length > 0, "Provide changes or submit the draft.");

export const applicationFilters = z.object({
  status: z.enum(ApplicationStatus).optional(),
  loanType: z.enum(LoanType).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

export const documentFilters = z.object({
  type: z.enum(DocumentType).optional(),
  status: z.enum(DocumentStatus).optional(),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});

export const documentTypeInput = z.enum(DocumentType);

export function applicationData(input: z.output<typeof applicationPatch>) {
  const { loanType, lenderName, requestedAmount, interestRate, tenureMonths, applicationDate, applicationReference } = input;
  return {
    loanType, lenderName, tenureMonths, applicationReference,
    requestedAmount: requestedAmount === undefined ? undefined : requestedAmount.toString(),
    interestRate: interestRate === undefined ? undefined : interestRate.toString(),
    applicationDate: applicationDate === undefined ? undefined : applicationDate ? new Date(applicationDate + "T00:00:00Z") : null,
  };
}
