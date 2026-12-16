import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ApplicationsView } from "@/components/features/applications/ApplicationsView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Applications" };

async function Content() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <ApplicationsView userId={user.id} />;
}

export default function Page() {
  return <div className="space-y-6">
    <PageHeader title="Loan Applications" description="Track your loan applications and manage drafts." />
    <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
  </div>;
}
