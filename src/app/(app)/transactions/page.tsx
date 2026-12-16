import { Suspense } from "react";
import { TransactionsView } from "@/components/features/transactions/TransactionsView";
import { PageSkeleton } from "@/components/shared/PageSkeleton";

export const metadata = {
  title: "Transactions",
};

export default function TransactionsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TransactionsView />
    </Suspense>
  );
}
