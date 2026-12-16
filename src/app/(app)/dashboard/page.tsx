import { z } from "zod";
import { DisclaimerBanner } from "@/components/shared/DisclaimerBanner";
import { formatInr } from "@/lib/format/currency";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AnalyticsView } from "@/components/features/analytics/AnalyticsView";
import { PageHeader } from "@/components/layout/PageHeader";
import { RecentTransactionsCard } from "@/components/features/transactions/RecentTransactionsCard";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Dashboard" };

async function DashboardContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const firstName = user.name.split(" ")[0];
  const [applications, unread, latestCalculation] = await Promise.all([
    prisma.loanApplication.groupBy({
      by: ["status"],
      where: { userId: user.id, status: { notIn: ["CLOSED", "REJECTED"] } },
      _count: { _all: true },
    }),
    prisma.notification.count({ where: { userId: user.id, readAt: null } }),
    prisma.loanCalculation.findFirst({
      where: { userId: user.id, kind: "ELIGIBILITY" },
      orderBy: { createdAt: "desc" }, select: { results: true, createdAt: true },
    }),
  ]);
  const estimate = z.object({
    status: z.enum(["Comfortable", "Moderate", "High repayment burden"]),
    emiToIncomeRatio: z.string().regex(/^\d+(\.\d+)?$/),
    newEmi: z.string().regex(/^\d+(\.\d+)?$/),
  }).safeParse(latestCalculation?.results);
  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Your recorded income, expenses, and cash flow in ₹ INR."
        actions={<>
          <Link href="/import" className={buttonVariants({ variant: "outline" })}>
            <Upload className="size-4" aria-hidden="true" /> Import statement
          </Link>
          <Link href="/transactions?add=1" className={buttonVariants()}>
            <Plus className="size-4" aria-hidden="true" /> Add transaction
          </Link>
        </>}
      />
      <AnalyticsView dashboard userId={user.id} />
      <div className="flex flex-wrap gap-2">
        <Link href="/eligibility" className={buttonVariants({ variant: "outline" })}>Estimate eligibility</Link>
        <Link href="/emi-calculator" className={buttonVariants({ variant: "outline" })}>Calculate EMI</Link>
        <Link href="/loan-comparison" className={buttonVariants({ variant: "outline" })}>Compare loans</Link>
      </div>
      {estimate.success && latestCalculation && <Card>
        <CardHeader><CardTitle>Latest saved eligibility estimate</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>{estimate.data.status} · {estimate.data.emiToIncomeRatio}% repayment-to-income · {formatInr(estimate.data.newEmi)} estimated EMI</p>
          <time dateTime={latestCalculation.createdAt.toISOString()} className="text-muted-foreground">{latestCalculation.createdAt.toISOString().slice(0, 10)}</time>
          <DisclaimerBanner />
        </CardContent>
      </Card>}
      <section className="grid gap-6 lg:grid-cols-3">
        <RecentTransactionsCard />
        <Card>
          <CardHeader className="flex flex-wrap justify-between gap-2">
            <CardTitle>Loan activity</CardTitle><Link href="/applications" className="text-xs text-primary underline">View applications</Link>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {applications.length ? <dl className="space-y-2">{applications.map(({ status, _count }) =>
              <div key={status} className="flex justify-between gap-3">
                <dt className="capitalize">{status.toLowerCase().replaceAll("_", " ")}</dt>
                <dd className="tabular-nums">{_count._all}</dd>
              </div>
            )}</dl> : <p className="text-muted-foreground">No active applications.</p>}
            <Link href="/notifications" className="text-primary underline">{unread} unread {unread === 1 ? "notification" : "notifications"}</Link>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return <Suspense fallback={<PageSkeleton />}><DashboardContent /></Suspense>;
}
