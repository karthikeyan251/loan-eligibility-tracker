import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ApplicationDetails } from "@/components/features/applications/DocumentViews";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Application details" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <ApplicationDetails userId={user.id} id={(await params).id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <div className="space-y-6">
    <PageHeader title="Application Details" description="Manage loan details, check the status timeline, and upload documents." />
    <Suspense fallback={<PageSkeleton />}><Content params={params} /></Suspense>
  </div>;
}
