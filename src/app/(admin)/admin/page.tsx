import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminView } from "@/components/features/admin/AdminViews";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Admin review" };

async function Content() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/forbidden");
  return <AdminView userId={user.id} />;
}

export default function Page() {
  return <div className="space-y-6">
    <PageHeader title="Admin Review" description="Review applications and track processing activity." />
    <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
  </div>;
}
