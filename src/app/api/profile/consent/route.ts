import type { NextRequest } from "next/server";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { consentUpdateSchema } from "@/lib/validators/profile";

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

    const parsed = consentUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const consent = parsed.data.consentFinancialProcessing;
    const acceptedAt = consent ? new Date() : null;

    const updated = await prisma.userProfile.upsert({
      where: { userId: sessionUser.id },
      create: {
        userId: sessionUser.id,
        consentFinancialProcessing: consent,
        consentAcceptedAt: acceptedAt,
      },
      update: {
        consentFinancialProcessing: consent,
        consentAcceptedAt: acceptedAt,
      },
      select: {
        consentFinancialProcessing: true,
        consentAcceptedAt: true,
      },
    });

    return ok({
      consentFinancialProcessing: updated.consentFinancialProcessing,
      consentAcceptedAt: updated.consentAcceptedAt
        ? updated.consentAcceptedAt.toISOString()
        : null,
    });
  } catch {
    console.error("[POST /api/profile/consent] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to update consent.", 500);
  }
}

