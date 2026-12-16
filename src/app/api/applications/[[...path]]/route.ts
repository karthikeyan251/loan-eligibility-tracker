import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { applicationData, applicationFields, applicationFilters, applicationPatch, resourceId } from "@/lib/applications/validation";
import { editableApplication, missingDocuments } from "@/lib/applications/checklist";
import { removeStoredObject } from "@/lib/applications/storage-cleanup";
import { Prisma } from "@/generated/prisma/client";

type Context = { params: Promise<{ path?: string[] }> };
const pageSize = 25;
const historyOrder = [{ createdAt: "asc" }, { id: "asc" }] as const;

export async function GET(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  try {
    if (!path.length) {
      const parsed = applicationFilters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!parsed.success) return zodErrorResponse(parsed.error);
      const { status, loanType, search, page } = parsed.data;
      const base = {
        userId: user.id, loanType,
        ...(search && { OR: [
          { lenderName: { contains: search, mode: "insensitive" as const } },
          { applicationReference: { contains: search, mode: "insensitive" as const } },
        ] }),
      };
      const where = { ...base, status };
      const [items, count, statuses] = await Promise.all([
        prisma.loanApplication.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (page - 1) * pageSize, take: pageSize }),
        prisma.loanApplication.count({ where }),
        prisma.loanApplication.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
      ]);
      return ok({ items, page, count, pageSize, statuses: Object.fromEntries(statuses.map(row => [row.status, row._count._all])) });
    }
    const id = resourceId.safeParse(path[0]);
    if (!id.success) return zodErrorResponse(id.error);
    const where = { id: id.data, userId: user.id };
    if (path.length === 2 && path[1] === "history") {
      const row = await prisma.loanApplication.findFirst({ where, select: { history: { orderBy: [...historyOrder] } } });
      return row ? ok(row.history) : fail("NOT_FOUND", "Application not found.", 404);
    }
    if (path.length === 1) {
      const row = await prisma.loanApplication.findFirst({ where });
      return row ? ok(row) : fail("NOT_FOUND", "Application not found.", 404);
    }
    if (path.length === 2 && path[1] === "documents") {
      const row = await prisma.loanApplication.findFirst({ where, select: { documents: { select: {
        id: true, applicationId: true, documentType: true, status: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true,
      }, orderBy: { documentType: "asc" } } } });
      return row ? ok(row.documents) : fail("NOT_FOUND", "Application not found.", 404);
    }
    return fail("NOT_FOUND", "Application endpoint not found.", 404);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load loan applications.", 500);
  }
}

export async function POST(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length === 2 && path[1] === "documents") {
    const { putDocument } = await import("@/lib/applications/documents");
    return putDocument(request, user.id, path[0]);
  }
  if (path.length) return fail("NOT_FOUND", "Application endpoint not found.", 404);
  const input = applicationFields.safeParse(await request.json().catch(() => null));
  if (!input.success) return zodErrorResponse(input.error);
  const { loanType, lenderName, requestedAmount, interestRate, tenureMonths, applicationDate, applicationReference } = input.data;
  try {
    const row = await prisma.loanApplication.create({ data: {
      userId: user.id, loanType, lenderName, requestedAmount: new Prisma.Decimal(requestedAmount),
      interestRate: new Prisma.Decimal(interestRate), tenureMonths, applicationReference,
      applicationDate: applicationDate ? new Date(applicationDate + "T00:00:00Z") : null,
      history: { create: { toStatus: "DRAFT", changedById: user.id, changedByRole: user.role } },
    } });
    return ok(row, 201);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to create a loan draft.", 500);
  }
}

export async function PATCH(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length !== 1) return fail("NOT_FOUND", "Application not found.", 404);
  const id = resourceId.safeParse(path[0]);
  if (!id.success) return zodErrorResponse(id.error);
  const parsed = applicationPatch.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return zodErrorResponse(parsed.error);
  const where = { id: id.data, userId: user.id };
  const { submit, acknowledgeMissingDocuments } = parsed.data;
  try {
    return await prisma.$transaction(async tx => {
      const current = await tx.loanApplication.findFirst({ where, select: { status: true, updatedAt: true, applicationDate: true } });
      if (!current) return fail("NOT_FOUND", "Application not found.", 404);
      if (!editableApplication(current.status) || (submit && current.status !== "DRAFT")) {
        return fail("STATUS_LOCKED", "This action is unavailable in the current application status.", 409);
      }
      const lock = await tx.loanApplication.updateMany({ where: { ...where, status: current.status }, data: { updatedAt: current.updatedAt } });
      if (!lock.count) return fail("STATUS_LOCKED", "The application changed. Refresh and try again.", 409);
      if (submit) {
        const documents = await tx.document.findMany({ where: { applicationId: id.data, userId: user.id }, select: { documentType: true, status: true } });
        if (!acknowledgeMissingDocuments && missingDocuments(documents).length) {
          return fail("DOCUMENTS_MISSING", "Some checklist documents are missing. Confirm to submit the draft anyway.", 409);
        }
      }
      const updated = await tx.loanApplication.update({
        where,
        data: {
          ...applicationData(parsed.data),
          ...(submit && {
            status: "SUBMITTED",
            applicationDate: parsed.data.applicationDate ? new Date(parsed.data.applicationDate + "T00:00:00Z") : current.applicationDate ?? new Date(),
            history: { create: { fromStatus: "DRAFT", toStatus: "SUBMITTED", changedById: user.id, changedByRole: user.role } },
          }),
        },
      });
      if (submit) await tx.notification.create({ data: {
        userId: user.id, title: "Application submitted", message: "Your application to " + updated.lenderName + " was marked submitted in LoanWise.",
        link: "/applications/" + updated.id,
      } });
      return ok(updated);
    });
  } catch {
    return fail("INTERNAL_ERROR", "Unable to update the application.", 500);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  const id = resourceId.safeParse(path[0]);
  if (path.length !== 1 || !id.success) return fail("NOT_FOUND", "Application not found.", 404);
  const where = { id: id.data, userId: user.id };
  try {
    const result = await prisma.$transaction(async tx => {
      const current = await tx.loanApplication.findFirst({ where, select: { status: true, updatedAt: true } });
      if (!current) return { response: fail("NOT_FOUND", "Application not found.", 404), keys: [] };
      if (current.status !== "DRAFT") return { response: fail("STATUS_LOCKED", "Only drafts can be deleted.", 409), keys: [] };
      const locked = await tx.loanApplication.updateMany({ where: { ...where, status: "DRAFT" }, data: { updatedAt: current.updatedAt } });
      if (!locked.count) return { response: fail("STATUS_LOCKED", "The draft changed. Refresh and try again.", 409), keys: [] };
      const documents = await tx.document.findMany({ where: { applicationId: id.data, userId: user.id }, select: { storageKey: true } });
      await tx.loanApplication.deleteMany({ where: { ...where, status: "DRAFT" } });
      return { response: ok({ id: id.data }), keys: documents.map(row => row.storageKey) };
    });
    await Promise.all(result.keys.map(removeStoredObject));
    return result.response;
  } catch {
    return fail("INTERNAL_ERROR", "Unable to delete the draft.", 500);
  }
}
