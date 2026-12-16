import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EligibilityView } from "@/components/features/loans/EligibilityView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Loan eligibility" };

async function LoanContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <EligibilityView userId={user.id} />;
}

export default function LoanPage() {
  return <div className="space-y-6">
    <PageHeader title="Loan Eligibility" description="Estimate how a new loan would affect your monthly budget." />
    <Suspense fallback={<PageSkeleton />}><LoanContent /></Suspense>
  </div>;
}
