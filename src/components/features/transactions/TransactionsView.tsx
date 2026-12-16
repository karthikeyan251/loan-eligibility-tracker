"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/layout/PageHeader";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import { SourceBadge } from "@/components/features/transactions/SourceBadge";
import {
  INITIAL_TRANSACTION_FILTERS,
  TransactionFilters,
  type TransactionFilterState,
} from "@/components/features/transactions/TransactionFilters";
import { TransactionFormModal } from "@/components/features/transactions/TransactionFormModal";
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS } from "@/config/categories";
import { TransactionType } from "@/generated/prisma/enums";
import { formatInr } from "@/lib/format/currency";
import type {
  TransactionDto,
  TransactionSummaryDto,
} from "@/lib/transactions/service";

interface TransactionsResponse {
  items: TransactionDto[];
  pagination: {
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  summary: TransactionSummaryDto;
}

function buildSearchParams(
  filters: TransactionFilterState,
  page: number,
  sortBy: "transactionDate" | "amount" | "category",
  sortOrder: "asc" | "desc"
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.preset) params.set("preset", filters.preset);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.category) params.set("category", filters.category);
  if (filters.paymentMethod) params.set("paymentMethod", filters.paymentMethod);
  if (filters.type) params.set("type", filters.type);
  if (filters.source) params.set("source", filters.source);
  if (filters.search) params.set("search", filters.search);
  params.set("page", String(page));
  params.set("pageSize", "25");
  params.set("sortBy", sortBy);
  params.set("sortOrder", sortOrder);
  return params;
}

function formatDisplayDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function TransactionsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [filters, setFilters] = React.useState<TransactionFilterState>(
    INITIAL_TRANSACTION_FILTERS
  );
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [sortBy, setSortBy] = React.useState<
    "transactionDate" | "amount" | "category"
  >("transactionDate");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingTxn, setEditingTxn] = React.useState<TransactionDto | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = React.useState<TransactionDto | null>(
    null
  );
  const [bulkDeleteOpen, setBulkDeleteOpen] = React.useState(false);

  const isAddFromQuery = searchParams.get("add") === "1";
  const effectiveModalOpen = modalOpen || isAddFromQuery;

  const handleModalOpenChange = (nextOpen: boolean) => {
    setModalOpen(nextOpen);
    if (!nextOpen) {
      setEditingTxn(null);
      if (isAddFromQuery) {
        router.replace("/transactions", { scroll: false });
      }
    }
  };

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const activeFilters = React.useMemo(
    () => ({ ...filters, search: debouncedSearch }),
    [filters, debouncedSearch]
  );

  const queryParamsString = React.useMemo(
    () => buildSearchParams(activeFilters, page, sortBy, sortOrder).toString(),
    [activeFilters, page, sortBy, sortOrder]
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["transactions", queryParamsString],
    queryFn: async (): Promise<TransactionsResponse> => {
      const res = await fetch(`/api/transactions?${queryParamsString}`, {
        cache: "no-store",
      });
      const payload = (await res.json()) as
        | { data: TransactionsResponse }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) {
        throw new Error(
          "error" in payload
            ? payload.error.message
            : "Failed to load transactions"
        );
      }
      return payload.data;
    },
  });

  const deleteOneMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/transactions/${id}`, {
        method: "DELETE",
      });
      const payload = (await res.json().catch(() => null)) as
        | { data: { deletedId: string } }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Unable to delete transaction."
        );
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setDeleteTarget(null);
      toast.success("Transaction deleted");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      const res = await fetch("/api/transactions/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { data: { deletedCount: number } }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Unable to delete selected transactions."
        );
      }
      return payload.data;
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setSelectedIds([]);
      setBulkDeleteOpen(false);
      toast.success(`Deleted ${res.deletedCount} transaction(s)`);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const handleFilterChange = (next: TransactionFilterState) => {
    setFilters(next);
    setPage(1);
    setSelectedIds([]);
  };

  const handleSort = (col: "transactionDate" | "amount" | "category") => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder(col === "category" ? "asc" : "desc");
    }
    setPage(1);
  };

  const items = data?.items ?? [];
  const allVisibleSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  const toggleAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedIds(items.map((i) => i.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)
    );
  };

  const handleExportCsv = () => {
    const params = buildSearchParams(activeFilters, 1, sortBy, sortOrder);
    params.set("export", "csv");
    const link = document.createElement("a");
    link.href = `/api/transactions?${params.toString()}`;
    link.download = "loanwise-transactions.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const summary = data?.summary;
  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Track, filter, edit, and export your income and expense entries in ₹ INR."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={handleExportCsv}
              className="h-10 gap-2 px-4"
            >
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingTxn(null);
                setModalOpen(true);
              }}
              className="h-10 gap-2 px-4"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add transaction
            </Button>
          </>
        }
      />

      <TransactionFilters
        filters={filters}
        onChange={handleFilterChange}
        onReset={() => {
          setFilters(INITIAL_TRANSACTION_FILTERS);
          setDebouncedSearch("");
          setPage(1);
          setSelectedIds([]);
        }}
      />

      {/* Summary Chips */}
      {summary ? (
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Badge variant="outline" className="h-7 px-3 font-medium">
            {summary.totalCount} matching{" "}
            {summary.totalCount === 1 ? "entry" : "entries"}
          </Badge>
          <Badge
            variant="outline"
            className="h-7 px-3 font-medium border-emerald-500/30 bg-emerald-500/5 text-success tabular-nums"
          >
            Income: +{formatInr(summary.incomeTotal)}
          </Badge>
          <Badge
            variant="outline"
            className="h-7 px-3 font-medium border-rose-500/30 bg-rose-500/5 text-danger tabular-nums"
          >
            Expenses: -{formatInr(summary.expenseTotal)}
          </Badge>
          <Badge variant="secondary" className="h-7 px-3 font-medium tabular-nums">
            Net cash flow: {formatInr(summary.netCashFlow)}
          </Badge>

          {selectedIds.length > 0 ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setBulkDeleteOpen(true)}
              className="ml-auto h-7 gap-1.5 px-3 text-xs"
            >
              <Trash2 className="size-3.5" />
              Delete {selectedIds.length} selected
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Content */}
      {isLoading ? (
        <Card className="rounded-xl border bg-card p-5 shadow-sm">
          <CardContent className="p-0 space-y-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Unable to load transactions</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {error instanceof Error
                ? error.message
                : "Please check your database connection and try again."}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              className="gap-1.5"
            >
              <RefreshCw className="size-3.5" />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No transactions found"
          description="No transactions match your current filters, or you haven't recorded any entries yet."
          actionLabel="Add transaction"
          onAction={() => {
            setEditingTxn(null);
            setModalOpen(true);
          }}
          secondaryLabel="Import statement"
          secondaryHref="/import"
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden md:block rounded-xl border bg-card shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="sticky top-0 bg-muted/60 backdrop-blur">
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allVisibleSelected}
                        onCheckedChange={(checked) =>
                          toggleAllVisible(checked === true)
                        }
                        aria-label="Select all transactions on this page"
                      />
                    </TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort("transactionDate")}
                        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                      >
                        Date
                        <ArrowDownUp className="size-3.5" aria-hidden="true" />
                      </button>
                    </TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        onClick={() => handleSort("category")}
                        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                      >
                        Category
                        <ArrowDownUp className="size-3.5" aria-hidden="true" />
                      </button>
                    </TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead className="text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("amount")}
                        className="ml-auto inline-flex items-center gap-1 font-medium hover:text-foreground"
                      >
                        Amount
                        <ArrowDownUp className="size-3.5" aria-hidden="true" />
                      </button>
                    </TableHead>
                    <TableHead className="w-12 text-right">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((txn) => {
                    const checked = selectedIds.includes(txn.id);
                    return (
                      <TableRow
                        key={txn.id}
                        className="hover:bg-slate-50 dark:hover:bg-muted/40"
                      >
                        <TableCell>
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(c) => toggleOne(txn.id, c === true)}
                            aria-label={`Select ${txn.description}`}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          {formatDisplayDate(txn.transactionDate)}
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          <div className="truncate font-medium text-foreground">
                            {txn.description}
                          </div>
                          {txn.isOwnAccountTransfer ? (
                            <span className="text-[11px] text-muted-foreground">
                              Own-account transfer (excluded)
                            </span>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs font-normal">
                            {CATEGORY_LABELS[txn.category]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {PAYMENT_METHOD_LABELS[txn.paymentMethod]}
                        </TableCell>
                        <TableCell>
                          <SourceBadge source={txn.source} />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <MoneyText
                            amount={txn.amount}
                            variant={
                              txn.isOwnAccountTransfer
                                ? "neutral"
                                : txn.transactionType === TransactionType.INCOME
                                ? "income"
                                : "expense"
                            }
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={`Actions for ${txn.description}`}
                                >
                                  <MoreHorizontal className="size-4" />
                                </Button>
                              }
                            />
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuItem
                                className="cursor-pointer"
                                onClick={() => {
                                  setEditingTxn(txn);
                                  setModalOpen(true);
                                }}
                              >
                                <Pencil className="size-4" />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                variant="destructive"
                                className="cursor-pointer"
                                onClick={() => setDeleteTarget(txn)}
                              >
                                <Trash2 className="size-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>

          {/* Mobile Stacked Card Rows */}
          <div className="space-y-3 md:hidden">
            {items.map((txn) => {
              const checked = selectedIds.includes(txn.id);
              return (
                <Card
                  key={txn.id}
                  className={cn(
                    "rounded-xl border bg-card p-4 shadow-sm",
                    checked && "border-primary/50"
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) => toggleOne(txn.id, c === true)}
                        aria-label={`Select ${txn.description}`}
                        className="mt-1"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium text-foreground truncate">
                          {txn.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDisplayDate(txn.transactionDate)} •{" "}
                          {PAYMENT_METHOD_LABELS[txn.paymentMethod]}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Badge variant="outline" className="text-[11px] font-normal">
                            {CATEGORY_LABELS[txn.category]}
                          </Badge>
                          <SourceBadge source={txn.source} />
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <MoneyText
                        amount={txn.amount}
                        variant={
                          txn.isOwnAccountTransfer
                            ? "neutral"
                            : txn.transactionType === TransactionType.INCOME
                            ? "income"
                            : "expense"
                        }
                      />
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Edit transaction"
                          onClick={() => {
                            setEditingTxn(txn);
                            setModalOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Delete transaction"
                          onClick={() => setDeleteTarget(txn)}
                        >
                          <Trash2 className="size-3.5 text-danger" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-4 pt-2">
              <p className="text-xs text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages} (
                {pagination.totalCount} total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    setSelectedIds([]);
                  }}
                  className="h-9 gap-1 px-3"
                >
                  <ChevronLeft className="size-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => {
                    setPage((p) => p + 1);
                    setSelectedIds([]);
                  }}
                  className="h-9 gap-1 px-3"
                >
                  Next
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <TransactionFormModal
        open={effectiveModalOpen}
        onOpenChange={handleModalOpenChange}
        editingTransaction={isAddFromQuery ? null : editingTxn}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDeleteTarget(null);
        }}
        title="Delete transaction?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.description}" (${formatInr(
                deleteTarget.amount
              )})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        loading={deleteOneMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteOneMutation.mutate(deleteTarget.id);
        }}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.length} selected transactions?`}
        description="This will permanently remove all selected transactions from your ledger."
        confirmLabel="Delete all selected"
        loading={bulkDeleteMutation.isPending}
        onConfirm={() => bulkDeleteMutation.mutate(selectedIds)}
      />
    </div>
  );
}
