import type { ApplicationStatus, DocumentStatus, DocumentType, LoanType, Role } from "@/generated/prisma/enums";

export interface Application {
  id: string;
  loanType: LoanType;
  lenderName: string;
  requestedAmount: string;
  interestRate: string;
  tenureMonths: number;
  applicationDate: string | null;
  applicationReference: string | null;
  status: ApplicationStatus;
  reviewComment: string | null;
  updatedAt: string;
}

export interface ApplicationHistory {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  changedByRole: Role;
  changedById: string;
  comment: string | null;
  createdAt: string;
}

export interface DocumentItem {
  id: string;
  applicationId: string;
  documentType: DocumentType;
  status: DocumentStatus;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  uploadedAt: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  count: number;
  pageSize: number;
}
