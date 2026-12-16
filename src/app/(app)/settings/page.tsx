import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/features/account/AccountSettings";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { getSessionUser } from "@/lib/auth/session";

export const metadata = { title: "Account settings" };

async function SettingsContent() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return <AccountSettings userId={user.id} />;
}

export default function SettingsPage() {
  return <div className="space-y-6">
    <PageHeader title="Settings" description="Manage your password, consent, and account data." />
    <Suspense fallback={<PageSkeleton />}><SettingsContent /></Suspense>
  </div>;
}
