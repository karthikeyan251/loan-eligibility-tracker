import { resourceId } from "@/lib/validators/resource-id";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  serializeTransaction,
  validatePatchForSource,
} from "@/lib/transactions/service";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const parsedId = resourceId.safeParse((await context.params).id);
    if (!parsedId.success) return fail("NOT_FOUND", "Transaction not found.", 404);
    const id = parsedId.data;
    const tx = await prisma.transaction.findFirst({
      where: { id, userId: sessionUser.id },
    });

    if (!tx) {
      return fail("NOT_FOUND", "Transaction not found.", 404);
    }

    return ok(serializeTransaction(tx));
  } catch {
    console.error("[GET /api/transactions/[id]] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to load transaction.", 500);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const parsedId = resourceId.safeParse((await context.params).id);
    if (!parsedId.success) return fail("NOT_FOUND", "Transaction not found.", 404);
    const id = parsedId.data;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: sessionUser.id },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Transaction not found.", 404);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return fail("INVALID_JSON", "Request body must be a JSON object.", 400);
    }

    const validated = validatePatchForSource(
      existing.source,
      body as Record<string, unknown>
    );
    if (!validated.ok) {
      return fail(validated.code, validated.message, validated.status);
    }

    const updated = await prisma.transaction.update({
      where: { id: existing.id },
      data: validated.data,
    });

    return ok(serializeTransaction(updated));
  } catch {
    console.error("[PATCH /api/transactions/[id]] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to update transaction.", 500);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const parsedId = resourceId.safeParse((await context.params).id);
    if (!parsedId.success) return fail("NOT_FOUND", "Transaction not found.", 404);
    const id = parsedId.data;
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: sessionUser.id },
      select: { id: true },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Transaction not found.", 404);
    }

    await prisma.transaction.delete({
      where: { id: existing.id },
    });

    return ok({ deletedId: existing.id });
  } catch {
    console.error("[DELETE /api/transactions/[id]] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to delete transaction.", 500);
  }
}
