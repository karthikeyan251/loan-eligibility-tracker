import { Suspense } from "react";
import { redirect } from "next/navigation";
import { NotificationsView } from "@/components/features/applications/NotificationsView";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Notifications" };

async function Content() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <NotificationsView userId={user.id} />;
}

export default function Page() {
  return <div className="space-y-6">
    <PageHeader title="Notifications" description="Review updates about your applications." />
    <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
  </div>;
}
