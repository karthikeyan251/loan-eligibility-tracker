import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminReviewView } from "@/components/features/admin/AdminViews";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Review application" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/forbidden");
  return <AdminReviewView userId={user.id} id={(await params).id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <div className="space-y-6">
    <PageHeader title="Review Application" description="Review documents and update the application status." />
    <Suspense fallback={<PageSkeleton />}><Content params={params} /></Suspense>
  </div>;
}
