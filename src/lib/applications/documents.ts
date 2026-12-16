import { randomUUID } from "node:crypto";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { getStorageProvider } from "@/lib/storage";
import { editableApplication } from "./checklist";
import { documentTypeInput, resourceId } from "./validation";
import { readDocumentForm, validateDocument } from "./document-file";
import { removeStoredObject } from "./storage-cleanup";
import type { Prisma } from "@/generated/prisma/client";

export const safeDocument = {
  id: true, applicationId: true, documentType: true, status: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true,
} as const;
export const ownedDocument = (userId: string, id: string) => ({ id, userId, application: { userId } });

export async function lockApplication(tx: Prisma.TransactionClient, userId: string, id: string) {
  const where = { id, userId };
  const row = await tx.loanApplication.findFirst({ where, select: { status: true, updatedAt: true } });
  if (!row) return fail("NOT_FOUND", "Application not found.", 404);
  if (!editableApplication(row.status)) return fail("STATUS_LOCKED", "Documents are locked in this application status.", 409);
  const updated = await tx.loanApplication.updateMany({
    where: { ...where, status: row.status },
    data: { updatedAt: row.updatedAt },
  });
  return updated.count ? null : fail("STATUS_LOCKED", "The application changed. Refresh and try again.", 409);
}

export async function putDocument(request: Request, userId: string, applicationId: string, replacementId?: string) {
  if (!resourceId.safeParse(applicationId).success) return fail("NOT_FOUND", "Application not found.", 404);
  let newKey: string | null = null;
  try {
    const application = await prisma.loanApplication.findFirst({ where: { id: applicationId, userId }, select: { status: true } });
    if (!application) return fail("NOT_FOUND", "Application not found.", 404);
    if (!editableApplication(application.status)) return fail("STATUS_LOCKED", "Documents are locked in this application status.", 409);
    const form = await readDocumentForm(request).catch(error => error instanceof RangeError ? "TOO_LARGE" : null);
    if (form === "TOO_LARGE") return fail("FILE_TOO_LARGE", "Choose a document of 5 MB or less.", 413);
    if (!form) return fail("INVALID_FORM", "Expected a multipart document upload.");
    const file = form.get("file");
    if (!(file instanceof File)) return fail("FILE_REQUIRED", "Choose a file to upload.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const checked = validateDocument(file.name, file.type, bytes);
    if ("error" in checked) return fail("INVALID_FILE", checked.error ?? "Choose a supported document.");
    const existing = replacementId ? await prisma.document.findFirst({
      where: { ...ownedDocument(userId, replacementId), applicationId }, select: { documentType: true },
    }) : null;
    if (replacementId && !existing) return fail("NOT_FOUND", "Document not found.", 404);
    const type = documentTypeInput.safeParse(existing?.documentType ?? form.get("documentType"));
    if (!type.success) return zodErrorResponse(type.error);

    const storageKey = "loan-documents/" + randomUUID();
    newKey = storageKey;
    await getStorageProvider().putObject({ key: storageKey, body: bytes, contentType: checked.mimeType });
    const saved = await prisma.$transaction(async tx => {
      const error = await lockApplication(tx, userId, applicationId);
      if (error) return { response: error, persisted: false, oldKey: null };
      const slot = await tx.document.findUnique({
        where: { applicationId_documentType: { applicationId, documentType: type.data } },
        select: { id: true, userId: true, storageKey: true, status: true },
      });
      if ((replacementId && slot?.id !== replacementId) || (slot && slot.userId !== userId)) {
        return { response: fail("NOT_FOUND", "Document not found.", 404), persisted: false, oldKey: null };
      }
      if (slot?.status === "VERIFIED" || (!replacementId && slot?.storageKey)) {
        return { response: fail("DOCUMENT_EXISTS", "Use Replace to change an existing unverified document.", 409), persisted: false, oldKey: null };
      }
      const data = { ...checked, storageKey, sizeBytes: bytes.length, status: "UPLOADED" as const, uploadedAt: new Date() };
      const row = slot ? await tx.document.update({ where: { id: slot.id }, data, select: safeDocument })
        : await tx.document.create({ data: { ...data, applicationId, userId, documentType: type.data }, select: safeDocument });
      return { response: ok(row, slot ? 200 : 201), persisted: true, oldKey: slot?.storageKey ?? null };
    });
    if (saved.persisted) {
      newKey = null;
      await removeStoredObject(saved.oldKey);
    }
    return saved.response;
  } catch {
    return fail("STORAGE_ERROR", "Unable to save the document.", 500);
  } finally {
    if (newKey) await removeStoredObject(newKey);
  }
}
