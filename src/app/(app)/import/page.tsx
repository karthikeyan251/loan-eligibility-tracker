import { Suspense } from "react";
import { ImportWizard } from "@/components/features/import/ImportWizard";
import { PageSkeleton } from "@/components/shared/PageSkeleton";

export const metadata = {
  title: "Import Statements",
};

export default function ImportPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ImportWizard />
    </Suspense>
  );
}
