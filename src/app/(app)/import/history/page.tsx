import { Suspense } from "react";
import { ImportHistoryView } from "@/components/features/import/ImportHistoryView";
import { PageSkeleton } from "@/components/shared/PageSkeleton";

export const metadata = {
  title: "Import History",
};

export default function ImportHistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ImportHistoryView />
    </Suspense>
  );
}
