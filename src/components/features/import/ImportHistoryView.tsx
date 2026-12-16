"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Download,
  FileText,
  History,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

interface ImportHistoryDto {
  id: string;
  fileName: string;
  fileType: string;
  sourcePlatform: string;
  status: string;
  totalRows: number;
  importedRows: number;
  skippedDuplicates: number;
  skippedTransfers: number;
  failedRows: number;
  errorReport: Array<{ row?: number; reason?: string }> | null;
  createdAt: string;
  completedAt: string | null;
}

export function ImportHistoryView() {
  const queryClient = useQueryClient();
  const [reportTarget, setReportTarget] = React.useState<ImportHistoryDto | null>(
    null
  );
  const [undoTarget, setUndoTarget] = React.useState<ImportHistoryDto | null>(
    null
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["imports-history"],
    queryFn: async (): Promise<ImportHistoryDto[]> => {
      const res = await fetch("/api/imports", { cache: "no-store" });
      const payload = (await res.json()) as
        | { data: ImportHistoryDto[] }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) {
        throw new Error(
          "error" in payload ? payload.error.message : "Failed to load history"
        );
      }
      return payload.data;
    },
  });

  const undoMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/imports/${id}?deleteTransactions=true`, {
        method: "DELETE",
      });
      const payload = (await res.json().catch(() => null)) as
        | { data: { removedTransactions: number } }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Unable to undo import."
        );
      }
      return payload.data;
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["imports-history"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      setUndoTarget(null);
      toast.success(
        `Import undone (${res.removedTransactions} transaction(s) removed)`
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import History"
        description="Inspect past statement imports, download skipped/error reports, or undo an import batch."
        actions={
          <Link
            href="/import"
            className={cn(
              buttonVariants({ variant: "default" }),
              "h-10 gap-2 px-4"
            )}
          >
            <Upload className="size-4" aria-hidden="true" />
            New import
          </Link>
        }
      />

      {isLoading ? (
        <Card className="rounded-xl border bg-card p-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </Card>
      ) : isError ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle>Unable to load import history</AlertTitle>
          <AlertDescription className="mt-2 flex items-center justify-between gap-3">
            <span>
              {error instanceof Error ? error.message : "Database error."}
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
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={History}
          title="No statement imports yet"
          description="Upload a CSV, XLSX, or PDF statement to track your import history here."
          actionLabel="Import statement"
          actionHref="/import"
        />
      ) : (
        <Card className="rounded-xl border bg-card shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Imported</TableHead>
                  <TableHead className="text-right">Duplicates</TableHead>
                  <TableHead className="text-right">Transfers</TableHead>
                  <TableHead className="text-right">Errors</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((imp) => (
                  <TableRow key={imp.id}>
                    <TableCell className="font-medium max-w-[200px] truncate">
                      {imp.fileName}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {imp.sourcePlatform} ({imp.fileType.toUpperCase()})
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(imp.createdAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          imp.status === "COMPLETED" ? "default" : "secondary"
                        }
                        className="text-[11px]"
                      >
                        {imp.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-medium text-success">
                      {imp.importedRows}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {imp.skippedDuplicates}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {imp.skippedTransfers}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-danger">
                      {imp.failedRows}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setReportTarget(imp)}
                          className="h-8 gap-1 text-xs"
                        >
                          <FileText className="size-3.5" />
                          Report
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setUndoTarget(imp)}
                          className="h-8 gap-1 text-xs text-danger hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                          Undo
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Report Dialog */}
      <Dialog
        open={Boolean(reportTarget)}
        onOpenChange={(o) => {
          if (!o) setReportTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import report — {reportTarget?.fileName}</DialogTitle>
            <DialogDescription>
              Skipped duplicates, transfers, and row parsing issues recorded
              during this import.
            </DialogDescription>
          </DialogHeader>

          {reportTarget ? (
            <div className="space-y-4">
              {Array.isArray(reportTarget.errorReport) &&
              reportTarget.errorReport.length > 0 ? (
                <div className="max-h-72 overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-20">Row</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reportTarget.errorReport.map((entry, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-mono text-xs">
                            #{entry.row ?? "—"}
                          </TableCell>
                          <TableCell className="text-xs">
                            {entry.reason ?? "Skipped"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-4 text-center">
                  No skipped or errored rows recorded for this import.
                </p>
              )}

              <div className="flex justify-end">
                <a
                  href={`/api/imports/${reportTarget.id}?report=csv`}
                  download={`import-report-${reportTarget.id}.csv`}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "h-9 gap-2 text-xs"
                  )}
                >
                  <Download className="size-3.5" />
                  Download CSV report
                </a>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(undoTarget)}
        onOpenChange={(o) => {
          if (!o) setUndoTarget(null);
        }}
        title="Undo this import?"
        description={
          undoTarget
            ? `This will permanently delete the import record "${undoTarget.fileName}" and remove its ${undoTarget.importedRows} imported transaction(s).`
            : ""
        }
        confirmLabel="Undo import"
        loading={undoMutation.isPending}
        onConfirm={() => {
          if (undoTarget) undoMutation.mutate(undoTarget.id);
        }}
      />
    </div>
  );
}
