import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DocumentsView } from "@/components/features/applications/DocumentViews";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Documents" };

async function Content() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <DocumentsView userId={user.id} />;
}

export default function Page() {
  return <div className="space-y-6">
    <PageHeader title="Documents" description="Manage private documents across your loan applications." />
    <Suspense fallback={<PageSkeleton />}><Content /></Suspense>
  </div>;
}
