import { PageHeader } from "@/components/layout/PageHeader";
import { ProfileForm } from "@/components/features/profile/ProfileForm";

export const metadata = {
  title: "Profile",
};

export default function ProfilePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Profile"
        description="Manage your personal details, monthly income baseline, and data processing consent."
      />
      <ProfileForm />
    </div>
  );
}

