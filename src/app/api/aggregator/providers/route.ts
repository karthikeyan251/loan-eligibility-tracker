import { connection } from "next/server";
import { fail, ok } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { mockAggregatorProvider } from "@/lib/aggregator/mock-provider";

// DEMO-ONLY: Returns mock RBI Account Aggregator institutions.
export async function GET() {
  await connection();
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const providers = await mockAggregatorProvider.listProviders();
    return ok({ providers, isDemo: true });
  } catch {
    console.error("[GET /api/aggregator/providers] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to list demo institutions.", 500);
  }
}
