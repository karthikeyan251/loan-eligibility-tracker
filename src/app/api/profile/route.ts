import { connection, type NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { profileUpdateSchema } from "@/lib/validators/profile";

export interface ProfileDto {
  id: string;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  dateOfBirth: string | null;
  city: string | null;
  employmentType: string | null;
  employerName: string | null;
  monthlyIncome: string | null;
  existingMonthlyEmi: string;
  otherMonthlyObligations: string;
  consentFinancialProcessing: boolean;
  consentAcceptedAt: string | null;
  updatedAt: string | null;
}

function serializeProfile(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  profile: {
    phone: string | null;
    dateOfBirth: Date | null;
    city: string | null;
    employmentType: string | null;
    employerName: string | null;
    monthlyIncome: Prisma.Decimal | null;
    existingMonthlyEmi: Prisma.Decimal;
    otherMonthlyObligations: Prisma.Decimal;
    consentFinancialProcessing: boolean;
    consentAcceptedAt: Date | null;
    updatedAt: Date;
  } | null;
}): ProfileDto {
  const p = user.profile;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: p?.phone ?? null,
    dateOfBirth: p?.dateOfBirth ? p.dateOfBirth.toISOString().slice(0, 10) : null,
    city: p?.city ?? null,
    employmentType: p?.employmentType ?? null,
    employerName: p?.employerName ?? null,
    monthlyIncome: p?.monthlyIncome ? p.monthlyIncome.toFixed(2) : null,
    existingMonthlyEmi: p ? p.existingMonthlyEmi.toFixed(2) : "0.00",
    otherMonthlyObligations: p ? p.otherMonthlyObligations.toFixed(2) : "0.00",
    consentFinancialProcessing: p?.consentFinancialProcessing ?? false,
    consentAcceptedAt: p?.consentAcceptedAt
      ? p.consentAcceptedAt.toISOString()
      : null,
    updatedAt: p?.updatedAt ? p.updatedAt.toISOString() : null,
  };
}

export async function GET() {
  await connection();
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        profile: true,
      },
    });

    if (!user) {
      return fail("NOT_FOUND", "User account not found.", 404);
    }

    return ok(serializeProfile(user));
  } catch {
    console.error("[GET /api/profile] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to load profile.", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const data = parsed.data;
    const dobDate = data.dateOfBirth ? new Date(`${data.dateOfBirth}T00:00:00.000Z`) : null;
    const monthlyIncomeDecimal =
      data.monthlyIncome !== null
        ? new Prisma.Decimal(data.monthlyIncome.toFixed(2))
        : null;
    const existingEmiDecimal = new Prisma.Decimal(
      data.existingMonthlyEmi.toFixed(2)
    );
    const otherObligationsDecimal = new Prisma.Decimal(
      data.otherMonthlyObligations.toFixed(2)
    );

    const updated = await prisma.$transaction(async (tx) => {
      return tx.user.update({
        where: { id: sessionUser.id },
        data: {
          name: data.name,
          profile: {
            upsert: {
              create: {
                phone: data.phone,
                dateOfBirth: dobDate,
                city: data.city,
                employmentType: data.employmentType,
                employerName: data.employerName,
                monthlyIncome: monthlyIncomeDecimal,
                existingMonthlyEmi: existingEmiDecimal,
                otherMonthlyObligations: otherObligationsDecimal,
              },
              update: {
                phone: data.phone,
                dateOfBirth: dobDate,
                city: data.city,
                employmentType: data.employmentType,
                employerName: data.employerName,
                monthlyIncome: monthlyIncomeDecimal,
                existingMonthlyEmi: existingEmiDecimal,
                otherMonthlyObligations: otherObligationsDecimal,
              },
            },
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          profile: true,
        },
      });
    });

    return ok(serializeProfile(updated));
  } catch {
    console.error("[PATCH /api/profile] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to save profile.", 500);
  }
}

