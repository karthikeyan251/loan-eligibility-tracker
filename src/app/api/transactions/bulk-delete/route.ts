import type { NextRequest } from "next/server";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { bulkDeleteTransactionsSchema } from "@/lib/validators/transaction";

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = bulkDeleteTransactionsSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const result = await prisma.transaction.deleteMany({
      where: {
        id: { in: parsed.data.ids },
        userId: sessionUser.id,
      },
    });

    return ok({ deletedCount: result.count });
  } catch {
    console.error("[POST /api/transactions/bulk-delete] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to delete selected transactions.", 500);
  }
}
