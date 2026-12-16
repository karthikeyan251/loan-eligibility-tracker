import type { NextRequest } from "next/server";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { hashPassword } from "@/lib/auth/password";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { prisma } from "@/lib/db/prisma";
import { registerSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  try {
    const forwardedFor = request.headers.get("x-forwarded-for") ?? "local";
    const clientIp = forwardedFor.split(",")[0]?.trim() || "local";
    const rate = checkRateLimit(`register:${clientIp}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return fail(
        "RATE_LIMITED",
        `Too many registration attempts. Please try again in ${rate.retryAfterSeconds} seconds.`,
        429
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const { name, email, password } = parsed.data;

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      return fail(
        "EMAIL_IN_USE",
        "An account with this email already exists.",
        409,
        { email: ["An account with this email already exists."] }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: "USER",
        profile: {
          create: {
            consentFinancialProcessing: true,
            consentAcceptedAt: new Date(),
          },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    return ok(created, 201);
  } catch {
    console.error("[POST /api/auth/register] Unexpected error");
    return fail(
      "INTERNAL_ERROR",
      "Unable to complete registration right now. Please try again.",
      500
    );
  }
}

