"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeftRight, RefreshCw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import { SourceBadge } from "@/components/features/transactions/SourceBadge";
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from "@/config/categories";
import { TransactionType } from "@/generated/prisma/enums";
import type { TransactionDto } from "@/lib/transactions/service";

interface RecentTransactionsResponse {
  items: TransactionDto[];
}

function formatShortDate(iso: string): string {
  const dt = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

export function RecentTransactionsCard() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["recent-transactions"],
    queryFn: async (): Promise<TransactionDto[]> => {
      const res = await fetch(
        "/api/transactions?page=1&pageSize=8&sortBy=transactionDate&sortOrder=desc",
        { cache: "no-store" }
      );
      const payload = (await res.json()) as
        | { data: RecentTransactionsResponse }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) {
        throw new Error(
          "error" in payload
            ? payload.error.message
            : "Failed to load recent transactions"
        );
      }
      return payload.data.items;
    },
  });

  return (
    <Card className="lg:col-span-2 h-full rounded-xl border bg-card p-5 shadow-sm">
      <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between">
        <CardTitle className="text-lg font-semibold">
          Recent Transactions
        </CardTitle>
        <Link
          href="/transactions"
          className="text-xs font-medium text-primary hover:underline"
        >
          View all
        </Link>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-1">
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive">
            <AlertCircle className="size-4" />
            <AlertDescription className="flex items-center justify-between gap-3">
              <span className="text-xs">
                {error instanceof Error
                  ? error.message
                  : "Unable to load recent transactions."}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
                className="h-8 gap-1 text-xs"
              >
                <RefreshCw className="size-3" />
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title="No transactions recorded"
            description="Start logging income and expenses manually or import a CSV/XLSX/PDF statement."
            actionLabel="Add first transaction"
            actionHref="/transactions?add=1"
          />
        ) : (
          <ul className="divide-y divide-border">
            {data.map((txn) => (
              <li
                key={txn.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground truncate">
                      {txn.description}
                    </p>
                    <SourceBadge source={txn.source} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>{formatShortDate(txn.transactionDate)}</span>
                    <span>•</span>
                    <span>{PAYMENT_METHOD_LABELS[txn.paymentMethod]}</span>
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {CATEGORY_LABELS[txn.category]}
                    </Badge>
                  </div>
                </div>
                <MoneyText
                  amount={txn.amount}
                  variant={
                    txn.isOwnAccountTransfer
                      ? "neutral"
                      : txn.transactionType === TransactionType.INCOME
                      ? "income"
                      : "expense"
                  }
                  className="shrink-0"
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
