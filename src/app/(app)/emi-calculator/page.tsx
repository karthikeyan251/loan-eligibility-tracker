import { Suspense } from "react";
import { redirect } from "next/navigation";
import { EmiView } from "@/components/features/loans/EmiView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "EMI calculator" };

async function LoanContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <EmiView userId={user.id} />;
}

export default function LoanPage() {
  return <div className="space-y-6">
    <PageHeader title="EMI Calculator" description="Estimate your monthly payment and explore the repayment schedule." />
    <Suspense fallback={<PageSkeleton />}><LoanContent /></Suspense>
  </div>;
}
