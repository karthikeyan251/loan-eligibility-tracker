import { Suspense } from "react";
import { BankConnectView } from "@/components/features/aggregator/BankConnectView";
import { PageSkeleton } from "@/components/shared/PageSkeleton";

export const metadata = {
  title: "Bank Connect (Demo)",
};

export default function BankConnectPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <BankConnectView />
    </Suspense>
  );
}
