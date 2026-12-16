import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { resourceId } from "@/lib/applications/validation";
import { z } from "zod";

type Context = { params: Promise<{ path?: string[] }> };
const pageNumber = z.coerce.number().int().min(1).max(10000).default(1);

export async function GET(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  if ((await context.params).path?.length) return fail("NOT_FOUND", "Notification endpoint not found.", 404);
  const page = pageNumber.safeParse(new URL(request.url).searchParams.get("page") ?? undefined);
  if (!page.success) return fail("VALIDATION_ERROR", "Choose a valid notification page.");
  const where = { userId: user.id };
  try {
    const [items, unread, count] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page.data - 1) * 25, take: 25 }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
      prisma.notification.count({ where }),
    ]);
    return ok({ items, unread, count, page: page.data, pageSize: 25 });
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load notifications.", 500);
  }
}

export async function PATCH(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length !== 2 || path[1] !== "read" || !resourceId.safeParse(path[0]).success) return fail("NOT_FOUND", "Notification not found.", 404);
  const where = { id: path[0], userId: user.id };
  try {
    const result = await prisma.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: new Date() } });
    if (result.count || await prisma.notification.findFirst({ where, select: { id: true } })) return ok({ id: path[0] });
    return fail("NOT_FOUND", "Notification not found.", 404);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to update the notification.", 500);
  }
}

export async function POST(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { path = [] } = await context.params;
  if (path.length !== 1 || path[0] !== "read-all") return fail("NOT_FOUND", "Notification endpoint not found.", 404);
  try {
    const result = await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    return ok({ count: result.count });
  } catch {
    return fail("INTERNAL_ERROR", "Unable to update notifications.", 500);
  }
}
