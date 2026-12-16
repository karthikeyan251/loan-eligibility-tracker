import type { ApplicationStatus } from "@/generated/prisma/enums";

export const reviewTransitions: Readonly<Record<ApplicationStatus, readonly ApplicationStatus[]>> = {
  DRAFT: [],
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["ADDITIONAL_DOCUMENTS_REQUIRED", "APPROVED", "REJECTED"],
  ADDITIONAL_DOCUMENTS_REQUIRED: ["UNDER_REVIEW"],
  APPROVED: ["CLOSED"],
  REJECTED: ["CLOSED"],
  CLOSED: [],
};

export function canReviewDocuments(status: ApplicationStatus) {
  return status === "UNDER_REVIEW" || status === "ADDITIONAL_DOCUMENTS_REQUIRED";
}
