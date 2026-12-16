import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { analyticsQuery, getAnalytics } from "@/lib/analytics/service";
import { escapeCsvCell } from "@/lib/transactions/filters";

const reports = z.enum(["summary", "category", "trend", "payment-methods", "income-vs-expense"]);

export async function GET(request: NextRequest, context: { params: Promise<{ report: string }> }) {
  const user = await getSessionUser();
  if (!user) return fail("UNAUTHORIZED", "Authentication required.", 401);
  const section = reports.safeParse((await context.params).report);
  if (!section.success) return fail("NOT_FOUND", "Analytics report not found.", 404);
  const query = analyticsQuery.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!query.success) return zodErrorResponse(query.error);

  try {
    const report = await getAnalytics(user.id, query.data);
    if (query.data.export === "csv") {
      const csv = [
        ["Report", "Label", "Income (INR)", "Expenses (INR)", "Amount (INR)"],
        ["Summary", "Net cash flow", report.summary.incomeTotal, report.summary.expenseTotal, report.summary.netCashFlow],
        ["Summary", "EMI payments", "", "", report.summary.emi],
        ...report["income-vs-expense"].map(row => ["Cash flow", row.label, row.income, row.expense, ""]),
        ...(["category", "trend", "payment-methods", "merchants"] as const).flatMap(key =>
          report[key].map(row => [key, row.label, "", "", row.amount])),
      ].map(row => row.map(escapeCsvCell).join(",")).join("\r\n");
      return new NextResponse(csv, { headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="loanwise-analytics.csv"',
        "Cache-Control": "no-store",
      } });
    }
    return ok(section.data === "summary" ? report : report[section.data]);
  } catch {
    return fail("INTERNAL_ERROR", "Unable to load analytics.", 500);
  }
}
