import { Prisma } from "@/generated/prisma/client";
import { getSessionUser } from "@/lib/auth/session";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { emiInputSchema, loanCompareSchema } from "@/lib/validators/loan";
import { applicationCreateSchema } from "@/lib/validators/application";
import { calculateAffordability } from "@/lib/finance/affordability";
import { fixed } from "@/lib/finance/emi";
import { calculationResults, calculationSchema, calculateComparison, confirmedEligibilitySchema, emiReport } from "@/lib/loans/calculations";
import { suggestedValues } from "@/lib/loans/suggestions";
import Decimal from "decimal.js";
import { z } from "zod";

type Context = { params: Promise<{ action: string }> };
const identifier = z.string().trim().min(1).max(128);
const draftSchema = confirmedEligibilitySchema.and(applicationCreateSchema.pick({ loanType: true, lenderName: true }));

export async function GET(_request: Request, { params }: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { action } = await params;
  try {
    if (action === "calculations") {
      const rows = await prisma.loanCalculation.findMany({
        where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100,
        select: { id: true, kind: true, label: true, inputs: true, results: true, createdAt: true },
      });
      return ok(rows);
    }
    if (action !== "suggestions") return fail("NOT_FOUND", "Loan endpoint not found.", 404);
    const now = new Date();
    const months = [3, 2, 1].map(offset =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1)).toISOString().slice(0, 7));
    const [profile, transactions] = await Promise.all([
      prisma.userProfile.findUnique({
        where: { userId: user.id },
        select: { monthlyIncome: true, existingMonthlyEmi: true, otherMonthlyObligations: true, employmentType: true },
      }),
      prisma.transaction.findMany({
        where: {
          userId: user.id, isOwnAccountTransfer: false,
          transactionDate: { gte: new Date(months[0] + "-01"), lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)) },
        },
        select: { amount: true, transactionType: true, category: true, description: true, transactionDate: true },
      }),
    ]);
    return ok({
      ...suggestedValues(transactions, months),
      profile: profile ? {
        monthlyIncome: profile.monthlyIncome?.toFixed(2) ?? null,
        existingMonthlyEmi: profile.existingMonthlyEmi.toFixed(2),
        otherMonthlyObligations: profile.otherMonthlyObligations.toFixed(2),
        employmentType: profile.employmentType,
      } : null,
    });
  } catch {
    return fail("INTERNAL_ERROR", "Unable to read loan data.", 500);
  }
}

export async function POST(request: Request, { params }: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const { action } = await params;
  const body: unknown = await request.json().catch(() => null);
  if (!body) return fail("INVALID_JSON", "Request body must be valid JSON.", 400);

  try {
    switch (action) {
      case "emi": {
        const parsed = emiInputSchema.safeParse(body);
        return parsed.success ? ok(emiReport(parsed.data)) : zodErrorResponse(parsed.error);
      }
      case "eligibility": {
        const parsed = confirmedEligibilitySchema.safeParse(body);
        return parsed.success ? ok(calculateAffordability(parsed.data)) : zodErrorResponse(parsed.error);
      }
      case "compare": {
        const parsed = loanCompareSchema.safeParse(body);
        return parsed.success ? ok(calculateComparison(parsed.data)) : zodErrorResponse(parsed.error);
      }
      case "calculations": {
        const parsed = calculationSchema.safeParse(body);
        if (!parsed.success) return zodErrorResponse(parsed.error);
        const { kind, label, inputs } = parsed.data;
        const saved = await prisma.loanCalculation.create({
          data: { userId: user.id, kind, label, inputs, results: calculationResults(parsed.data) },
          select: { id: true, kind: true, label: true, inputs: true, results: true, createdAt: true },
        });
        return ok(saved, 201);
      }
      case "draft": {
        const parsed = draftSchema.safeParse(body);
        if (!parsed.success) return zodErrorResponse(parsed.error);
        const { loanType, lenderName, desiredAmount, annualRate, tenureMonths } = parsed.data;
        const amount = fixed(new Decimal(desiredAmount));
        if (new Decimal(amount).isZero()) return fail("VALIDATION_ERROR", "The requested amount must be at least ₹0.01.");
        const draft = await prisma.loanApplication.create({
          data: {
            userId: user.id, loanType, lenderName, requestedAmount: new Prisma.Decimal(amount),
            interestRate: new Prisma.Decimal(fixed(new Decimal(annualRate))), tenureMonths,
            history: { create: { toStatus: "DRAFT", changedById: user.id, changedByRole: user.role } },
          },
          select: { id: true, status: true },
        });
        return ok(draft, 201);
      }
      default: return fail("NOT_FOUND", "Loan endpoint not found.", 404);
    }
  } catch {
    return fail("INTERNAL_ERROR", "Unable to complete the loan calculation request.", 500);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  if ((await params).action !== "calculations") return fail("NOT_FOUND", "Loan endpoint not found.", 404);
  const id = identifier.safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success) return zodErrorResponse(id.error);
  try {
    const result = await prisma.loanCalculation.deleteMany({ where: { userId: user.id, id: id.data } });
    return result.count ? ok({ id: id.data }) : fail("NOT_FOUND", "Saved calculation not found.", 404);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to delete the saved calculation.", 500);
  }
}
