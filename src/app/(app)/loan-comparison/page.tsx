import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ComparisonView } from "@/components/features/loans/ComparisonView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Loan comparison" };

async function LoanContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <ComparisonView userId={user.id} />;
}

export default function LoanPage() {
  return <div className="space-y-6">
    <PageHeader title="Loan Comparison" description="Compare the cost and repayment schedule of up to four loans." />
    <Suspense fallback={<PageSkeleton />}><LoanContent /></Suspense>
  </div>;
}
