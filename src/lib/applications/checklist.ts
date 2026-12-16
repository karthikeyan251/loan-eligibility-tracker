import { ApplicationStatus, DocumentStatus, DocumentType } from "@/generated/prisma/enums";

export const applicationLabels: Record<ApplicationStatus, string> = {
  DRAFT: "Draft", SUBMITTED: "Submitted", UNDER_REVIEW: "Under review",
  ADDITIONAL_DOCUMENTS_REQUIRED: "Additional documents required", APPROVED: "Approved",
  REJECTED: "Rejected", CLOSED: "Closed",
};

export const documentLabels: Record<DocumentType, string> = {
  IDENTITY_PROOF: "Identity proof", ADDRESS_PROOF: "Address proof", SALARY_SLIP: "Salary slip",
  BANK_STATEMENT: "Bank statement", EMPLOYMENT_PROOF: "Employment proof", OTHER: "Other",
};

export const requiredDocuments: DocumentType[] = ["IDENTITY_PROOF", "ADDRESS_PROOF", "BANK_STATEMENT"];

export function missingDocuments(rows: Array<{ documentType: DocumentType; status: DocumentStatus }>) {
  const available = new Set(rows.filter(row => row.status === "UPLOADED" || row.status === "VERIFIED").map(row => row.documentType));
  return requiredDocuments.filter(type => !available.has(type));
}

export function editableApplication(status: ApplicationStatus) {
  return status === "DRAFT" || status === "ADDITIONAL_DOCUMENTS_REQUIRED";
}
