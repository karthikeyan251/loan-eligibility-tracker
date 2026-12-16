import { adminAccess } from "@/lib/admin/access";
import { verifySignedToken } from "@/lib/storage/local";
import { getStorageProvider } from "@/lib/storage";
import { getSessionUser } from "@/lib/auth/session";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { documentFilters, resourceId } from "@/lib/applications/validation";
import { lockApplication, ownedDocument, putDocument, safeDocument } from "@/lib/applications/documents";
import { removeStoredObject } from "@/lib/applications/storage-cleanup";

type Context = { params: Promise<{ path?: string[] }> };

export async function GET(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  const url = new URL(request.url);
  try {
    if (!path.length) {
      const parsed = documentFilters.safeParse(Object.fromEntries(url.searchParams));
      if (!parsed.success) return zodErrorResponse(parsed.error);
      const { page, status, type } = parsed.data;
      const where = { userId: user.id, application: { userId: user.id }, documentType: type, status };
      const [items, count] = await Promise.all([
        prisma.document.findMany({
          where, orderBy: [{ applicationId: "asc" }, { documentType: "asc" }], skip: (page - 1) * 25, take: 25,
          select: { ...safeDocument, application: { select: { lenderName: true, loanType: true, status: true } } },
        }),
        prisma.document.count({ where }),
      ]);
      return ok({ items, count, page, pageSize: 25 });
    }
    if (path.length === 1 && path[0] === "signed") {
      const id = resourceId.safeParse(url.searchParams.get("id"));
      const token = verifySignedToken(url.searchParams.get("token") ?? "");
      if (!id.success || !token) return fail("INVALID_LINK", "This document link has expired or is invalid.", 404);
      const review = url.searchParams.get("review") === "1";
      if (review && (await adminAccess()).response) return fail("NOT_FOUND", "Document not found.", 404);
      const row = await prisma.document.findFirst({
        where: { ...(review ? { id: id.data } : ownedDocument(user.id, id.data)), storageKey: token.key },
        select: { storageKey: true, fileName: true, mimeType: true },
      });
      if (!row?.storageKey || !row.fileName || !row.mimeType) return fail("NOT_FOUND", "Document not found.", 404);
      const bytes = await getStorageProvider().getObject(row.storageKey);
      const fileName = encodeURIComponent(row.fileName).replace(/['()*]/g, value => "%" + value.charCodeAt(0).toString(16));
      return new Response(new Uint8Array(bytes), { headers: {
        "Content-Type": row.mimeType, "Content-Length": String(bytes.length),
        "Content-Disposition": (url.searchParams.get("download") === "1" ? "attachment" : "inline") + "; filename*=UTF-8''" + fileName,
        "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'", "Referrer-Policy": "no-referrer",
      } });
    }
    if (path.length !== 2 || path[1] !== "download" || !resourceId.safeParse(path[0]).success) return fail("NOT_FOUND", "Document not found.", 404);
    const row = await prisma.document.findFirst({
      where: ownedDocument(user.id, path[0]), select: { id: true, storageKey: true, fileName: true, mimeType: true },
    });
    if (!row?.storageKey || !row.fileName || !row.mimeType) return fail("NOT_FOUND", "Document not found.", 404);
    const expiresInSeconds = 120;
    const signed = await getStorageProvider().getSignedDownloadUrl({ key: row.storageKey, fileName: row.fileName, mimeType: row.mimeType, expiresInSeconds });
    const link = signed + "&id=" + encodeURIComponent(row.id) + (url.searchParams.get("download") === "1" ? "&download=1" : "");
    if (url.searchParams.get("redirect") === "1") return new Response(null, {
      status: 302, headers: { Location: link, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
    });
    const response = ok({ url: link, expiresInSeconds });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return fail("STORAGE_ERROR", "Unable to load the document.", 500);
  }
}

export async function PUT(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length !== 1 || !resourceId.safeParse(path[0]).success) return fail("NOT_FOUND", "Document not found.", 404);
  try {
    const row = await prisma.document.findFirst({ where: ownedDocument(user.id, path[0]), select: { applicationId: true } });
    return row ? putDocument(request, user.id, row.applicationId, path[0]) : fail("NOT_FOUND", "Document not found.", 404);
  } catch {
    return fail("STORAGE_ERROR", "Unable to replace the document.", 500);
  }
}

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length !== 1 || !resourceId.safeParse(path[0]).success) return fail("NOT_FOUND", "Document not found.", 404);
  const where = ownedDocument(user.id, path[0]);
  try {
    const result = await prisma.$transaction(async tx => {
      const row = await tx.document.findFirst({ where, select: { applicationId: true } });
      if (!row) return { response: fail("NOT_FOUND", "Document not found.", 404), key: null };
      const error = await lockApplication(tx, user.id, row.applicationId);
      if (error) return { response: error, key: null };
      const current = await tx.document.findFirst({ where, select: { storageKey: true, status: true } });
      if (!current) return { response: fail("NOT_FOUND", "Document not found.", 404), key: null };
      if (current.status === "VERIFIED") return { response: fail("STATUS_LOCKED", "Verified documents cannot be removed.", 409), key: null };
      await tx.document.deleteMany({ where });
      return { response: ok({ id: path[0] }), key: current.storageKey };
    });
    await removeStoredObject(result.key);
    return result.response;
  } catch {
    return fail("STORAGE_ERROR", "Unable to remove the document.", 500);
  }
}
