import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AnalyticsView } from "@/components/features/analytics/AnalyticsView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Analytics" };

async function AnalyticsContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <AnalyticsView userId={user.id} />;
}

export default function AnalyticsPage() {
  return <div className="space-y-6">
    <PageHeader title="Financial Analytics" description="Explore your cash flow, transaction categories, and spending patterns." />
    <Suspense fallback={<PageSkeleton />}><AnalyticsContent /></Suspense>
  </div>;
}
