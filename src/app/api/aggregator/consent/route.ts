import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { mockAggregatorProvider } from "@/lib/aggregator/mock-provider";

const consentSchema = z.object({
  providerId: z.string().min(1, "Select an institution"),
});

// DEMO-ONLY: Creates a mock RBI Account Aggregator consent artifact.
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

    const parsed = consentSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const consent = await mockAggregatorProvider.createConsent({
      userId: sessionUser.id,
      providerId: parsed.data.providerId,
    });

    return ok(consent, 201);
  } catch {
    console.error("[POST /api/aggregator/consent] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to create demo consent.", 500);
  }
}
