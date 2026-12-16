import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { adminAccess } from "@/lib/admin/access";
import { canReviewDocuments, reviewTransitions } from "@/lib/admin/review";
import { applicationFilters, resourceId } from "@/lib/applications/validation";
import { applicationLabels } from "@/lib/applications/checklist";
import { safeDocument } from "@/lib/applications/documents";
import { adminDocumentVerifySchema, adminStatusUpdateSchema } from "@/lib/validators/application";
import { getStorageProvider } from "@/lib/storage";
import type { Prisma } from "@/generated/prisma/client";

type Context = { params: Promise<{ path: string[] }> };
const userFields = { id: true, name: true, email: true } as const;

async function stats() {
  const from = new Date();
  from.setUTCDate(1);
  from.setUTCHours(0, 0, 0, 0);
  from.setUTCMonth(from.getUTCMonth() - 11);
  const [groups, activity, outcomes] = await Promise.all([
    prisma.loanApplication.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.loanApplication.findMany({ where: { createdAt: { gte: from } }, select: { createdAt: true } }),
    prisma.loanApplication.findMany({
      where: { history: { some: { toStatus: { in: ["APPROVED", "REJECTED"] } } } },
      select: { history: {
        where: { toStatus: { in: ["SUBMITTED", "APPROVED", "REJECTED"] } },
        orderBy: { createdAt: "asc" }, select: { toStatus: true, createdAt: true },
      } },
    }),
  ]);
  const months = new Map<string, number>();
  for (let offset = 0; offset < 12; offset++) {
    const date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + offset, 1));
    months.set(date.toISOString().slice(0, 7), 0);
  }
  for (const row of activity) {
    const key = row.createdAt.toISOString().slice(0, 7);
    if (months.has(key)) months.set(key, (months.get(key) ?? 0) + 1);
  }
  const durations = outcomes.flatMap(({ history }) => {
    const submitted = history.find(event => event.toStatus === "SUBMITTED");
    const decision = history.find(event => event.toStatus !== "SUBMITTED");
    return submitted && decision && decision.createdAt >= submitted.createdAt
      ? [(decision.createdAt.getTime() - submitted.createdAt.getTime()) / 86_400_000] : [];
  });
  return ok({
    distribution: groups.map(row => ({ status: row.status, count: row._count._all })),
    timeseries: [...months].map(([month, count]) => ({ month, count })),
    averageProcessingDays: durations.length ? durations.reduce((total, value) => total + value, 0) / durations.length : null,
  });
}

export async function GET(request: Request, { params }: Context) {
  try {
    const access = await adminAccess();
    if (access.response) return access.response;
    const [resource, id, command, ...rest] = (await params).path;
    if (rest.length) return fail("NOT_FOUND", "Admin endpoint not found.", 404);
    if (resource === "stats" && !id) return await stats();
    if (resource === "applications" && !id) {
      const filters = applicationFilters.safeParse(Object.fromEntries(new URL(request.url).searchParams));
      if (!filters.success) return zodErrorResponse(filters.error);
      const { status, search, loanType, page } = filters.data;
      const contains = search ? { contains: search, mode: "insensitive" as const } : undefined;
      const where: Prisma.LoanApplicationWhereInput = {
        status, loanType, ...(contains && { OR: [
          { lenderName: contains }, { applicationReference: contains },
          { user: { name: contains } }, { user: { email: contains } },
        ] }),
      };
      const [items, count] = await Promise.all([
        prisma.loanApplication.findMany({
          where, include: { user: { select: userFields } }, skip: (page - 1) * 25, take: 25,
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        }),
        prisma.loanApplication.count({ where }),
      ]);
      return ok({ items, count, page, pageSize: 25 });
    }
    if (!resourceId.safeParse(id).success) return fail("NOT_FOUND", "Admin resource not found.", 404);
    if (resource === "applications" && !command) {
      const row = await prisma.loanApplication.findUnique({ where: { id }, include: {
        user: { select: userFields },
        documents: { select: safeDocument, orderBy: { documentType: "asc" } },
        history: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      } });
      return row ? ok(row) : fail("NOT_FOUND", "Application not found.", 404);
    }
    if (resource === "documents" && command === "download") {
      const row = await prisma.document.findUnique({ where: { id }, select: { id: true, storageKey: true, fileName: true, mimeType: true } });
      if (!row?.storageKey || !row.fileName || !row.mimeType) return fail("NOT_FOUND", "Document not found.", 404);
      const signed = await getStorageProvider().getSignedDownloadUrl({ key: row.storageKey, fileName: row.fileName, mimeType: row.mimeType, expiresInSeconds: 120 });
      const location = signed + "&id=" + encodeURIComponent(row.id) + "&review=1";
      return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
    }
    return fail("NOT_FOUND", "Admin endpoint not found.", 404);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load admin data.", 500);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const access = await adminAccess();
    if (access.response) return access.response;
    const admin = access.user;
    const [resource, id, command, ...rest] = (await params).path;
    if (rest.length || !resourceId.safeParse(id).success) return fail("NOT_FOUND", "Admin resource not found.", 404);
    const body: unknown = await request.json().catch(() => null);
    if (resource === "applications" && command === "status") {
      const input = adminStatusUpdateSchema.safeParse(body);
      if (!input.success) return zodErrorResponse(input.error);
      const { status, comment } = input.data;
      return await prisma.$transaction(async tx => {
        const current = await tx.loanApplication.findUnique({ where: { id }, select: { status: true, userId: true, lenderName: true } });
        if (!current) return fail("NOT_FOUND", "Application not found.", 404);
        if (!reviewTransitions[current.status].includes(status)) return fail("STATUS_LOCKED", "That status change is unavailable.", 409);
        const update = await tx.loanApplication.updateMany({ where: { id, status: current.status }, data: { status, reviewComment: comment } });
        if (!update.count) return fail("STATUS_LOCKED", "The application changed. Refresh and try again.", 409);
        await tx.applicationStatusHistory.create({ data: {
          applicationId: id, fromStatus: current.status, toStatus: status, changedById: admin.id, changedByRole: "ADMIN", comment,
        } });
        await tx.notification.create({ data: {
          userId: current.userId, title: "Application status updated",
          message: current.lenderName + " · " + applicationLabels[status],
          link: "/applications/" + id,
        } });
        return ok({ id, status });
      });
    }
    if (resource === "documents" && command === "verify") {
      const input = adminDocumentVerifySchema.safeParse(body);
      if (!input.success) return zodErrorResponse(input.error);
      return await prisma.$transaction(async tx => {
        const row = await tx.document.findUnique({
          where: { id }, select: { applicationId: true, storageKey: true, status: true, application: { select: { status: true, updatedAt: true } } },
        });
        if (!row?.storageKey) return fail("NOT_FOUND", "Uploaded document not found.", 404);
        if (!canReviewDocuments(row.application.status)) return fail("STATUS_LOCKED", "Open this application for review first.", 409);
        if (row.status === input.data.status) return ok({ id, status: row.status });
        const lock = await tx.loanApplication.updateMany({
          where: { id: row.applicationId, status: row.application.status, updatedAt: row.application.updatedAt },
          data: { updatedAt: row.application.updatedAt },
        });
        if (!lock.count) return fail("STATUS_LOCKED", "The application changed. Refresh and try again.", 409);
        const updated = await tx.document.updateMany({
          where: { id, storageKey: row.storageKey, status: row.status }, data: { status: input.data.status },
        });
        return updated.count ? ok({ id, status: input.data.status }) : fail("STATUS_LOCKED", "The document changed. Refresh and try again.", 409);
      });
    }
    return fail("NOT_FOUND", "Admin endpoint not found.", 404);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to apply the review change.", 500);
  }
}
