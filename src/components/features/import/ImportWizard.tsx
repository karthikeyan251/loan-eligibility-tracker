"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookmarkPlus,
  Building2,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  GitMerge,
  History,
  Info,
  Loader2,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { DemoBadge } from "@/components/shared/DemoBadge";
import { MoneyText } from "@/components/shared/MoneyText";
import { CATEGORY_LABELS } from "@/config/categories";
import { Category, TransactionType } from "@/generated/prisma/enums";
import { formatInr } from "@/lib/format/currency";
import { PLATFORM_PRESETS } from "@/lib/import/presets";
import type {
  AmountStyle,
  ColumnMappingConfig,
  DateFormatOption,
  DuplicateResolution,
  ImportPreviewSummary,
  PreviewImportRow,
  RawParsedRow,
  RowError,
  SourcePlatform,
} from "@/lib/import/types";
import type { ProfileDto } from "@/app/api/profile/route";

type WizardStep = 1 | 2 | 3 | 4 | 5;

interface UploadResponseData {
  importId: string;
  fileName: string;
  fileType: string;
  sourcePlatform: SourcePlatform;
  sheets: string[];
  activeSheet: string | null;
  detectedHeaders: string[];
  suggestedMapping: ColumnMappingConfig;
  totalRows: number;
  sampleRows: RawParsedRow[];
  pdfBestEffort: boolean;
}

interface PreviewResponseData {
  importId: string;
  fileName: string;
  fileType: string;
  sourcePlatform: SourcePlatform;
  mapping: ColumnMappingConfig;
  summary: ImportPreviewSummary;
  rows: PreviewImportRow[];
  errors: RowError[];
}

interface MappingPresetDto {
  id: string;
  name: string;
  sourcePlatform: SourcePlatform;
  mapping: ColumnMappingConfig;
}

interface EditableRowState {
  row: PreviewImportRow;
  include: boolean;
  category: Category;
  isOwnAccountTransfer: boolean;
  duplicateResolution: DuplicateResolution;
}

const STEP_TITLES: Array<{ step: WizardStep; label: string }> = [
  { step: 1, label: "Upload" },
  { step: 2, label: "Map columns" },
  { step: 3, label: "Review" },
  { step: 4, label: "Confirm" },
  { step: 5, label: "Done" },
];

export function ImportWizard() {
  const queryClient = useQueryClient();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [step, setStep] = React.useState<WizardStep>(1);
  const [platform, setPlatform] = React.useState<SourcePlatform>("BANK");
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [dragActive, setDragActive] = React.useState(false);

  const [uploadData, setUploadData] = React.useState<UploadResponseData | null>(
    null
  );
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [mapping, setMapping] = React.useState<ColumnMappingConfig | null>(null);

  const [presetModalOpen, setPresetModalOpen] = React.useState(false);
  const [presetName, setPresetName] = React.useState("");

  const [previewSummary, setPreviewSummary] =
    React.useState<ImportPreviewSummary | null>(null);
  const [reviewRows, setReviewRows] = React.useState<EditableRowState[]>([]);
  const [parserErrors, setParserErrors] = React.useState<RowError[]>([]);
  const [reviewFilter, setReviewFilter] = React.useState<
    "ALL" | "NEEDS_REVIEW" | "DUPLICATES" | "TRANSFERS" | "ERRORS"
  >("ALL");
  const [checkedRows, setCheckedRows] = React.useState<number[]>([]);
  const [bulkCategory, setBulkCategory] = React.useState<Category>(Category.OTHER);
  const [fuzzyModalRow, setFuzzyModalRow] =
    React.useState<EditableRowState | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const [commitResult, setCommitResult] = React.useState<{
    importId: string;
    importedRows: number;
    skippedDuplicates: number;
    skippedTransfers: number;
    failedRows: number;
  } | null>(null);

  // Consent status
  const { data: profile, isLoading: profileLoading } = useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<ProfileDto> => {
      const res = await fetch("/api/profile", { cache: "no-store" });
      const payload = (await res.json()) as
        | { data: ProfileDto }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) {
        throw new Error("Unable to verify consent status.");
      }
      return payload.data;
    },
  });

  const consentMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/profile/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consentFinancialProcessing: true }),
      });
      if (!res.ok) throw new Error("Unable to save consent.");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Consent recorded. You can now upload statements.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const { data: presets } = useQuery({
    queryKey: ["import-presets"],
    queryFn: async (): Promise<MappingPresetDto[]> => {
      const res = await fetch("/api/imports/presets", { cache: "no-store" });
      const payload = (await res.json()) as
        | { data: MappingPresetDto[] }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) return [];
      return payload.data;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!selectedFile) throw new Error("Please select a statement file.");
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("sourcePlatform", platform);

      const res = await fetch("/api/imports", {
        method: "POST",
        body: formData,
      });
      const payload = (await res.json().catch(() => null)) as
        | { data: UploadResponseData }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Failed to upload and parse statement."
        );
      }
      return payload.data;
    },
    onSuccess: (data) => {
      setUploadData(data);
      setHeaders(data.detectedHeaders);
      setMapping(data.suggestedMapping);
      setStep(2);
      toast.success(`Parsed ${data.totalRows} rows from ${data.fileName}`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const mappingMutation = useMutation({
    mutationFn: async (nextMapping: ColumnMappingConfig) => {
      if (!uploadData) throw new Error("No active import.");
      const patchRes = await fetch(`/api/imports/${uploadData.importId}/mapping`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextMapping),
      });
      const patchPayload = (await patchRes.json().catch(() => null)) as
        | {
            data: {
              mapping: ColumnMappingConfig;
              detectedHeaders?: string[];
            };
          }
        | { error: { message: string } }
        | null;
      if (!patchRes.ok || !patchPayload || "error" in patchPayload) {
        throw new Error(
          patchPayload && "error" in patchPayload
            ? patchPayload.error.message
            : "Failed to save column mapping."
        );
      }

      if (patchPayload.data.detectedHeaders) {
        setHeaders(patchPayload.data.detectedHeaders);
        setMapping(patchPayload.data.mapping);
      }

      const prevRes = await fetch(`/api/imports/${uploadData.importId}/preview`, {
        cache: "no-store",
      });
      const prevPayload = (await prevRes.json().catch(() => null)) as
        | { data: PreviewResponseData }
        | { error: { message: string } }
        | null;
      if (!prevRes.ok || !prevPayload || "error" in prevPayload) {
        throw new Error(
          prevPayload && "error" in prevPayload
            ? prevPayload.error.message
            : "Failed to generate import preview."
        );
      }
      return prevPayload.data;
    },
    onSuccess: (preview) => {
      setPreviewSummary(preview.summary);
      setParserErrors(preview.errors);
      setReviewRows(
        preview.rows.map((r) => ({
          row: r,
          include: r.defaultInclude,
          category: r.suggestedCategory,
          isOwnAccountTransfer: r.isOwnAccountTransfer,
          duplicateResolution: r.defaultResolution,
        }))
      );
      setCheckedRows([]);
      setReviewFilter("ALL");
      setStep(3);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const savePresetMutation = useMutation({
    mutationFn: async () => {
      if (!mapping) throw new Error("No mapping configured.");
      const res = await fetch("/api/imports/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: presetName.trim(),
          sourcePlatform: platform,
          mapping,
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { data: MappingPresetDto }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Unable to save preset."
        );
      }
      return payload.data;
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ["import-presets"] });
      setPresetModalOpen(false);
      setPresetName("");
      toast.success(`Saved mapping preset "${saved.name}"`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!uploadData) throw new Error("No import session.");
      const res = await fetch(`/api/imports/${uploadData.importId}/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: reviewRows.map((item) => ({
            rowNumber: item.row.rowNumber,
            include: item.include,
            category: item.category,
            isOwnAccountTransfer: item.isOwnAccountTransfer,
            duplicateResolution: item.duplicateResolution,
            matchedTransactionId: item.row.fuzzyMatch?.transactionId,
          })),
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | {
            data: {
              importId: string;
              importedRows: number;
              skippedDuplicates: number;
              skippedTransfers: number;
              failedRows: number;
            };
          }
        | { error: { message: string } }
        | null;
      if (!res.ok || !payload || "error" in payload) {
        throw new Error(
          payload && "error" in payload
            ? payload.error.message
            : "Failed to commit import."
        );
      }
      return payload.data;
    },
    onSuccess: (res) => {
      setCommitResult(res);
      setConfirmOpen(false);
      setStep(5);
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["imports-history"] });
      toast.success(`Imported ${res.importedRows} transaction(s)`);
    },
    onError: (err: Error) => {
      setConfirmOpen(false);
      toast.error(err.message);
    },
  });

  const filteredReviewRows = React.useMemo(() => {
    return reviewRows.filter((item) => {
      if (reviewFilter === "NEEDS_REVIEW") {
        return (
          item.row.confidence === "low" ||
          item.row.duplicateStatus === "POSSIBLE_DUPLICATE"
        );
      }
      if (reviewFilter === "DUPLICATES") {
        return item.row.duplicateStatus !== "NONE";
      }
      if (reviewFilter === "TRANSFERS") {
        return item.isOwnAccountTransfer;
      }
      return true;
    });
  }, [reviewRows, reviewFilter]);

  const includedCount = React.useMemo(
    () =>
      reviewRows.filter(
        (r) =>
          r.include &&
          r.row.duplicateStatus !== "EXACT_DUPLICATE" &&
          !(
            r.row.duplicateStatus === "POSSIBLE_DUPLICATE" &&
            r.duplicateResolution !== "KEEP_BOTH"
          )
      ).length,
    [reviewRows]
  );

  const handleApplyBulkCategory = () => {
    if (checkedRows.length === 0) return;
    const selectedSet = new Set(checkedRows);
    setReviewRows((prev) =>
      prev.map((item) =>
        selectedSet.has(item.row.rowNumber)
          ? { ...item, category: bulkCategory }
          : item
      )
    );
    toast.success(`Updated category for ${checkedRows.length} row(s)`);
  };

  const resetWizard = () => {
    setStep(1);
    setSelectedFile(null);
    setUploadData(null);
    setMapping(null);
    setReviewRows([]);
    setPreviewSummary(null);
    setParserErrors([]);
    setCommitResult(null);
  };

  const hasConsent = Boolean(profile?.consentFinancialProcessing);
  const presetInfo = PLATFORM_PRESETS[platform];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import Statements"
        description="Upload CSV, XLSX, or PDF statements with automatic categorization, transfer detection, and deduplication."
        actions={
          <Link
            href="/import/history"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "h-10 gap-2 px-4"
            )}
          >
            <History className="size-4" aria-hidden="true" />
            Import history
          </Link>
        }
      />

      {/* Stepper */}
      <nav aria-label="Import progress" className="rounded-xl border bg-card p-4 shadow-sm">
        <ol className="grid grid-cols-5 gap-2">
          {STEP_TITLES.map((item) => {
            const active = step === item.step;
            const completed = step > item.step;
            return (
              <li
                key={item.step}
                className="flex flex-col sm:flex-row items-center gap-2 text-center sm:text-left"
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    completed
                      ? "bg-success text-white"
                      : active
                      ? "bg-primary text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {completed ? <Check className="size-3.5" /> : item.step}
                </span>
                <span
                  className={cn(
                    "text-xs font-medium",
                    active || completed ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {item.label}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Consent Gate */}
      {!profileLoading && !hasConsent ? (
        <Alert>
          <ShieldCheck className="size-4 text-primary" />
          <AlertTitle>Financial data processing consent required</AlertTitle>
          <AlertDescription className="mt-2 space-y-3">
            <p className="text-sm text-muted-foreground">
              Before importing statements, please confirm consent: &ldquo;I
              consent to LoanWise processing my uploaded financial data to provide
              analytics.&rdquo;
            </p>
            <Button
              type="button"
              onClick={() => consentMutation.mutate()}
              disabled={consentMutation.isPending}
              className="h-10 gap-2"
            >
              {consentMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Grant consent &amp; continue
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* STEP 1: Upload */}
      {step === 1 ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2 rounded-xl border bg-card p-5 shadow-sm">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-semibold">
                1. Choose platform &amp; upload statement
              </CardTitle>
              <CardDescription>
                Supported formats: .csv, .xlsx (no macros), and .pdf (best effort),
                up to 10 MB and 20,000 rows.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="import-platform">Source platform</Label>
                <Select
                  value={platform}
                  onValueChange={(val) => {
                    if (val) setPlatform(val as SourcePlatform);
                  }}
                >
                  <SelectTrigger id="import-platform" className="h-10 w-full rounded-lg">
                    <SelectValue>{presetInfo.label}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(PLATFORM_PRESETS).map((p) => (
                      <SelectItem key={p.platform} value={p.platform}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {presetInfo.exportHelp}
                </p>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) setSelectedFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
                  dragActive
                    ? "border-primary bg-primary-soft/50"
                    : "border-border hover:border-primary/40 hover:bg-muted/30"
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setSelectedFile(f);
                  }}
                />
                <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <Upload className="size-6" />
                </div>
                {selectedFile ? (
                  <>
                    <p className="text-sm font-semibold text-foreground">
                      {selectedFile.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {(selectedFile.size / 1024).toFixed(1)} KB • Click to replace
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-foreground">
                      Drag and drop your statement here, or click to browse
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      CSV, XLSX, or PDF (PDF parsing is best-effort)
                    </p>
                  </>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={!selectedFile || !hasConsent || uploadMutation.isPending}
                  onClick={() => uploadMutation.mutate()}
                  className="h-10 gap-2 px-5"
                >
                  {uploadMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Uploading &amp; parsing...
                    </>
                  ) : (
                    <>
                      Continue to mapping
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <Building2 className="size-4 text-primary" />
                  Account Aggregator
                </span>
                <DemoBadge />
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Want to preview RBI-style consent-based bank sync? Try our Account
                Aggregator demo flow using fictional statements routed through the
                same deduplication pipeline.
              </p>
              <Link
                href="/bank-connect"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-9 w-full text-xs"
                )}
              >
                Open Bank Connect (Demo)
              </Link>
            </Card>

            <Alert>
              <Info className="size-4 text-info" />
              <AlertTitle className="text-xs font-semibold">
                Safe &amp; private parsing
              </AlertTitle>
              <AlertDescription className="text-xs text-muted-foreground">
                We verify MIME types and file magic bytes, reject macro-enabled
                workbooks, and never request UPI PINs or net-banking passwords.
              </AlertDescription>
            </Alert>
          </div>
        </div>
      ) : null}

      {/* STEP 2: Map Columns */}
      {step === 2 && uploadData && mapping ? (
        <Card className="rounded-xl border bg-card p-5 shadow-sm space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">
                2. Map statement columns ({uploadData.fileName})
              </h2>
              <p className="text-xs text-muted-foreground">
                Detected {uploadData.totalRows} data rows. Adjust any column or load
                a saved preset.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {presets && presets.length > 0 ? (
                <Select
                  onValueChange={(presetId) => {
                    const found = presets.find((p) => p.id === presetId);
                    if (found) {
                      setMapping(found.mapping);
                      toast.success(`Applied preset "${found.name}"`);
                    }
                  }}
                >
                  <SelectTrigger className="h-9 w-48 text-xs">
                    <SelectValue placeholder="Load saved preset">
                      Load saved preset
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPresetModalOpen(true)}
                className="h-9 gap-1.5 text-xs"
              >
                <BookmarkPlus className="size-3.5" />
                Save as preset
              </Button>
            </div>
          </div>

          {uploadData.pdfBestEffort ? (
            <Alert>
              <Info className="size-4 text-info" />
              <AlertDescription className="text-xs">
                PDF extraction is best-effort. Please double-check the mapped
                columns and preview rows below.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 md:grid-cols-3">
            {uploadData.sheets.length > 1 ? (
              <div className="space-y-1.5">
                <Label>Workbook sheet</Label>
                <Select
                  value={mapping.sheetName ?? uploadData.sheets[0]}
                  onValueChange={(sheet) => {
                    if (sheet) {
                      const updated = { ...mapping, sheetName: sheet };
                      setMapping(updated);
                      mappingMutation.mutate(updated);
                    }
                  }}
                >
                  <SelectTrigger className="h-10 w-full">
                    <SelectValue>
                      {mapping.sheetName ?? uploadData.sheets[0]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {uploadData.sheets.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Date column *</Label>
              <Select
                value={mapping.dateColumn}
                onValueChange={(val) => {
                  if (val) setMapping({ ...mapping, dateColumn: val });
                }}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>{mapping.dateColumn}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Date format</Label>
              <Select
                value={mapping.dateFormat}
                onValueChange={(val) => {
                  if (val)
                    setMapping({
                      ...mapping,
                      dateFormat: val as DateFormatOption,
                    });
                }}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>{mapping.dateFormat}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="AUTO">AUTO (Indian DD/MM default)</SelectItem>
                  <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                  <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                  <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                  <SelectItem value="DD-MMM-YYYY">DD-MMM-YYYY</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Description column *</Label>
              <Select
                value={mapping.descriptionColumn}
                onValueChange={(val) => {
                  if (val) setMapping({ ...mapping, descriptionColumn: val });
                }}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>{mapping.descriptionColumn}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Amount style *</Label>
              <Select
                value={mapping.amountStyle}
                onValueChange={(val) => {
                  if (val)
                    setMapping({
                      ...mapping,
                      amountStyle: val as AmountStyle,
                    });
                }}
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>
                    {mapping.amountStyle === "separate_debit_credit"
                      ? "Separate Debit & Credit"
                      : mapping.amountStyle === "amount_with_type"
                      ? "Amount + Dr/Cr Type column"
                      : "Single signed Amount"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single_signed">
                    Single signed Amount
                  </SelectItem>
                  <SelectItem value="separate_debit_credit">
                    Separate Debit &amp; Credit
                  </SelectItem>
                  <SelectItem value="amount_with_type">
                    Amount + Dr/Cr Type column
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {mapping.amountStyle === "separate_debit_credit" ? (
              <>
                <div className="space-y-1.5">
                  <Label>Debit / Withdrawal column</Label>
                  <Select
                    value={mapping.debitColumn ?? ""}
                    onValueChange={(val) =>
                      setMapping({ ...mapping, debitColumn: val || undefined })
                    }
                  >
                    <SelectTrigger className="h-10 w-full">
                      <SelectValue>{mapping.debitColumn || "Select"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Credit / Deposit column</Label>
                  <Select
                    value={mapping.creditColumn ?? ""}
                    onValueChange={(val) =>
                      setMapping({ ...mapping, creditColumn: val || undefined })
                    }
                  >
                    <SelectTrigger className="h-10 w-full">
                      <SelectValue>{mapping.creditColumn || "Select"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>Amount column</Label>
                  <Select
                    value={mapping.amountColumn ?? ""}
                    onValueChange={(val) =>
                      setMapping({ ...mapping, amountColumn: val || undefined })
                    }
                  >
                    <SelectTrigger className="h-10 w-full">
                      <SelectValue>{mapping.amountColumn || "Select"}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {mapping.amountStyle === "amount_with_type" ? (
                  <div className="space-y-1.5">
                    <Label>Type / Dr-Cr column</Label>
                    <Select
                      value={mapping.typeColumn ?? ""}
                      onValueChange={(val) =>
                        setMapping({ ...mapping, typeColumn: val || undefined })
                      }
                    >
                      <SelectTrigger className="h-10 w-full">
                        <SelectValue>{mapping.typeColumn || "Select"}</SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {headers.map((h) => (
                          <SelectItem key={h} value={h}>
                            {h}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </>
            )}

            <div className="space-y-1.5">
              <Label>Status column (optional)</Label>
              <Select
                value={mapping.statusColumn || "__NONE__"}
                onValueChange={(val) =>
                  setMapping({
                    ...mapping,
                    statusColumn: val === "__NONE__" ? undefined : val ?? undefined,
                  })
                }
              >
                <SelectTrigger className="h-10 w-full">
                  <SelectValue>{mapping.statusColumn || "None"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">None</SelectItem>
                  {headers.map((h) => (
                    <SelectItem key={h} value={h}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Sample raw rows */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Sample rows (first {uploadData.sampleRows.length})
            </p>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    {headers.map((h) => (
                      <TableHead key={h} className="whitespace-nowrap text-xs">
                        {h}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {uploadData.sampleRows.map((sample) => (
                    <TableRow key={sample.rowNumber}>
                      {headers.map((h) => (
                        <TableCell
                          key={h}
                          className="whitespace-nowrap text-xs text-muted-foreground"
                        >
                          {sample.cells[h] || "—"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button type="button" variant="outline" onClick={resetWizard}>
              Start over
            </Button>
            <Button
              type="button"
              disabled={mappingMutation.isPending}
              onClick={() => mappingMutation.mutate(mapping)}
              className="h-10 gap-2 px-5"
            >
              {mappingMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Analyzing rows...
                </>
              ) : (
                <>
                  Preview &amp; deduplicate
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* STEP 3: Review */}
      {step === 3 && previewSummary ? (
        <div className="space-y-4">
          {/* Summary Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="h-7 px-3">
              Found: {previewSummary.totalParsed}
            </Badge>
            <Badge
              variant="outline"
              className="h-7 px-3 border-emerald-500/30 bg-emerald-500/5 text-success"
            >
              Importable: {includedCount}
            </Badge>
            <Badge variant="secondary" className="h-7 px-3">
              Exact duplicates: {previewSummary.exactDuplicatesCount}
            </Badge>
            <Badge
              variant="outline"
              className="h-7 px-3 border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
            >
              Possible duplicates: {previewSummary.possibleDuplicatesCount}
            </Badge>
            <Badge variant="outline" className="h-7 px-3">
              Transfers: {previewSummary.transfersCount}
            </Badge>
            <Badge variant="outline" className="h-7 px-3 text-danger">
              Errors/Skipped: {previewSummary.errorCount}
            </Badge>
            <Badge variant="outline" className="h-7 px-3 tabular-nums text-success">
              Credit: +{formatInr(previewSummary.totalCredit)}
            </Badge>
            <Badge variant="outline" className="h-7 px-3 tabular-nums text-danger">
              Debit: -{formatInr(previewSummary.totalDebit)}
            </Badge>
          </div>

          <Card className="rounded-xl border bg-card p-4 shadow-sm space-y-4">
            {/* Filter Tabs & Bulk Category */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ["ALL", `All (${reviewRows.length})`],
                    ["NEEDS_REVIEW", `Needs review (${previewSummary.needsReviewCount})`],
                    [
                      "DUPLICATES",
                      `Duplicates (${
                        previewSummary.exactDuplicatesCount +
                        previewSummary.possibleDuplicatesCount
                      })`,
                    ],
                    ["TRANSFERS", `Transfers (${previewSummary.transfersCount})`],
                    ["ERRORS", `Errors (${parserErrors.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    variant={reviewFilter === key ? "default" : "outline"}
                    onClick={() => setReviewFilter(key)}
                    className="h-8 text-xs"
                  >
                    {label}
                  </Button>
                ))}
              </div>

              {checkedRows.length > 0 && reviewFilter !== "ERRORS" ? (
                <div className="flex items-center gap-2">
                  <Select
                    value={bulkCategory}
                    onValueChange={(v) => {
                      if (v) setBulkCategory(v as Category);
                    }}
                  >
                    <SelectTrigger className="h-8 w-44 text-xs">
                      <SelectValue>{CATEGORY_LABELS[bulkCategory]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(Category).map((c) => (
                        <SelectItem key={c} value={c}>
                          {CATEGORY_LABELS[c]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleApplyBulkCategory}
                    className="h-8 text-xs"
                  >
                    Set category ({checkedRows.length})
                  </Button>
                </div>
              ) : null}
            </div>

            {reviewFilter === "ERRORS" ? (
              parserErrors.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No row errors or skipped status rows.
                </p>
              ) : (
                <div className="max-h-[420px] overflow-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">Row</TableHead>
                        <TableHead>Reason</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parserErrors.map((err) => (
                        <TableRow key={`${err.rowNumber}-${err.reason}`}>
                          <TableCell className="font-mono text-xs">
                            #{err.rowNumber}
                          </TableCell>
                          <TableCell className="text-xs text-danger">
                            {err.reason}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )
            ) : (
              <div className="max-h-[460px] overflow-auto rounded-lg border">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={
                            filteredReviewRows.length > 0 &&
                            filteredReviewRows.every((r) =>
                              checkedRows.includes(r.row.rowNumber)
                            )
                          }
                          onCheckedChange={(c) => {
                            if (c === true) {
                              setCheckedRows(
                                filteredReviewRows.map((r) => r.row.rowNumber)
                              );
                            } else {
                              setCheckedRows([]);
                            }
                          }}
                          aria-label="Select all visible rows"
                        />
                      </TableHead>
                      <TableHead>Include</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Flags</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredReviewRows.map((item) => {
                      const r = item.row;
                      const isExactDup = r.duplicateStatus === "EXACT_DUPLICATE";
                      const isPossibleDup =
                        r.duplicateStatus === "POSSIBLE_DUPLICATE";
                      const lowConfidence = r.confidence === "low";
                      return (
                        <TableRow
                          key={r.rowNumber}
                          className={cn(
                            lowConfidence && !isExactDup && "bg-amber-500/5",
                            isExactDup && "opacity-55"
                          )}
                        >
                          <TableCell>
                            <Checkbox
                              checked={checkedRows.includes(r.rowNumber)}
                              onCheckedChange={(c) => {
                                setCheckedRows((prev) =>
                                  c === true
                                    ? [...prev, r.rowNumber]
                                    : prev.filter((n) => n !== r.rowNumber)
                                );
                              }}
                              aria-label={`Select row ${r.rowNumber}`}
                            />
                          </TableCell>
                          <TableCell>
                            <Checkbox
                              disabled={isExactDup}
                              checked={item.include}
                              onCheckedChange={(c) => {
                                setReviewRows((prev) =>
                                  prev.map((x) =>
                                    x.row.rowNumber === r.rowNumber
                                      ? { ...x, include: c === true }
                                      : x
                                  )
                                );
                              }}
                              aria-label={`Include row ${r.rowNumber}`}
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs tabular-nums">
                            {r.dateIso}
                          </TableCell>
                          <TableCell className="max-w-[240px]">
                            <p className="truncate text-xs font-medium text-foreground">
                              {r.description}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <span
                                title={`Confidence: ${r.confidence}`}
                                className={cn(
                                  "size-2 shrink-0 rounded-full",
                                  r.confidence === "high"
                                    ? "bg-success"
                                    : r.confidence === "medium"
                                    ? "bg-warning"
                                    : "bg-danger"
                                )}
                              />
                              <Select
                                value={item.category}
                                onValueChange={(val) => {
                                  if (!val) return;
                                  setReviewRows((prev) =>
                                    prev.map((x) =>
                                      x.row.rowNumber === r.rowNumber
                                        ? { ...x, category: val as Category }
                                        : x
                                    )
                                  );
                                }}
                              >
                                <SelectTrigger className="h-8 w-40 text-xs">
                                  <SelectValue>
                                    {CATEGORY_LABELS[item.category]}
                                  </SelectValue>
                                </SelectTrigger>
                                <SelectContent>
                                  {Object.values(Category).map((c) => (
                                    <SelectItem key={c} value={c}>
                                      {CATEGORY_LABELS[c]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isExactDup ? (
                                <Badge variant="secondary" className="text-[11px]">
                                  Exact duplicate (skipped)
                                </Badge>
                              ) : null}
                              {isPossibleDup ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setFuzzyModalRow(item)}
                                  className="h-7 gap-1 border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-700 dark:text-amber-300"
                                >
                                  <GitMerge className="size-3" />
                                  Possible dup ({item.duplicateResolution})
                                </Button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewRows((prev) =>
                                    prev.map((x) =>
                                      x.row.rowNumber === r.rowNumber
                                        ? {
                                            ...x,
                                            isOwnAccountTransfer:
                                              !x.isOwnAccountTransfer,
                                          }
                                        : x
                                    )
                                  );
                                }}
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[11px]",
                                  item.isOwnAccountTransfer
                                    ? "border-primary/40 bg-primary-soft text-primary font-medium"
                                    : "border-border text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {item.isOwnAccountTransfer
                                  ? "Own transfer"
                                  : "Mark transfer"}
                              </button>
                            </div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <MoneyText
                              amount={r.amount}
                              variant={
                                item.isOwnAccountTransfer
                                  ? "neutral"
                                  : r.type === TransactionType.INCOME
                                  ? "income"
                                  : "expense"
                              }
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
              >
                Back to mapping
              </Button>
              <Button
                type="button"
                onClick={() => setStep(4)}
                className="h-10 gap-2 px-5"
              >
                Review &amp; confirm
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      {/* STEP 4: Confirm */}
      {step === 4 && uploadData && previewSummary ? (
        <Card className="rounded-xl border bg-card p-6 shadow-sm space-y-5">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">4. Confirm statement import</h2>
            <p className="text-sm text-muted-foreground">
              Verify the summary below before committing rows to your ledger in a
              single atomic database transaction.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border p-3.5">
              <p className="text-xs text-muted-foreground">File</p>
              <p className="mt-1 font-medium truncate">{uploadData.fileName}</p>
            </div>
            <div className="rounded-lg border p-3.5">
              <p className="text-xs text-muted-foreground">Rows to import</p>
              <p className="mt-1 text-xl font-semibold text-success tabular-nums">
                {includedCount}
              </p>
            </div>
            <div className="rounded-lg border p-3.5">
              <p className="text-xs text-muted-foreground">Skipped duplicates</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {previewSummary.exactDuplicatesCount +
                  reviewRows.filter(
                    (r) =>
                      r.row.duplicateStatus === "POSSIBLE_DUPLICATE" &&
                      r.duplicateResolution !== "KEEP_BOTH"
                  ).length}
              </p>
            </div>
            <div className="rounded-lg border p-3.5">
              <p className="text-xs text-muted-foreground">Own-account transfers</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {reviewRows.filter((r) => r.isOwnAccountTransfer).length}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStep(3)}
            >
              Back to review
            </Button>
            <Button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="h-10 gap-2 px-5"
            >
              <FileSpreadsheet className="size-4" />
              Commit import
            </Button>
          </div>
        </Card>
      ) : null}

      {/* STEP 5: Done */}
      {step === 5 && commitResult ? (
        <Card className="rounded-xl border bg-card p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-success">
            <CheckCircle2 className="size-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">Statement import complete</h2>
            <p className="text-sm text-muted-foreground">
              Imported {commitResult.importedRows} transaction(s); skipped{" "}
              {commitResult.skippedDuplicates} duplicate(s) and{" "}
              {commitResult.failedRows} errored/skipped row(s).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/transactions"
              className={cn(buttonVariants({ variant: "default" }), "h-10 px-5")}
            >
              View transactions
            </Link>
            <Link
              href="/import/history"
              className={cn(buttonVariants({ variant: "outline" }), "h-10 px-5")}
            >
              View import history
            </Link>
            <Button
              type="button"
              variant="ghost"
              onClick={resetWizard}
              className="h-10 px-4"
            >
              Import another file
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Save Preset Modal */}
      <Dialog open={presetModalOpen} onOpenChange={setPresetModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save column mapping preset</DialogTitle>
            <DialogDescription>
              Reuse this mapping for future {presetInfo.label} uploads.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="preset-name">Preset name</Label>
            <Input
              id="preset-name"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="e.g. HDFC Savings CSV"
              className="h-10"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPresetModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={presetName.trim().length < 2 || savePresetMutation.isPending}
              onClick={() => savePresetMutation.mutate()}
            >
              {savePresetMutation.isPending ? "Saving..." : "Save preset"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fuzzy Duplicate Side-by-Side Modal */}
      <Dialog
        open={Boolean(fuzzyModalRow)}
        onOpenChange={(o) => {
          if (!o) setFuzzyModalRow(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Possible duplicate of manual entry</DialogTitle>
            <DialogDescription>
              Compare the imported row against your existing manual transaction and
              choose how to resolve it.
            </DialogDescription>
          </DialogHeader>

          {fuzzyModalRow?.row.fuzzyMatch ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-3.5 space-y-1">
                <Badge variant="outline" className="text-[10px]">
                  Imported Row #{fuzzyModalRow.row.rowNumber}
                </Badge>
                <p className="text-sm font-semibold pt-1">
                  {fuzzyModalRow.row.description}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fuzzyModalRow.row.dateIso} •{" "}
                  {formatInr(fuzzyModalRow.row.amount)}
                </p>
              </div>
              <div className="rounded-lg border p-3.5 space-y-1 bg-muted/30">
                <Badge variant="secondary" className="text-[10px]">
                  Existing Manual Entry
                </Badge>
                <p className="text-sm font-semibold pt-1">
                  {fuzzyModalRow.row.fuzzyMatch.description}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fuzzyModalRow.row.fuzzyMatch.dateIso} •{" "}
                  {formatInr(fuzzyModalRow.row.fuzzyMatch.amount)}
                </p>
              </div>
            </div>
          ) : null}

          <DialogFooter className="flex-wrap gap-2 sm:justify-between">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                if (!fuzzyModalRow) return;
                setReviewRows((prev) =>
                  prev.map((x) =>
                    x.row.rowNumber === fuzzyModalRow.row.rowNumber
                      ? { ...x, include: false, duplicateResolution: "SKIP" }
                      : x
                  )
                );
                setFuzzyModalRow(null);
              }}
            >
              Skip import
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (!fuzzyModalRow) return;
                  setReviewRows((prev) =>
                    prev.map((x) =>
                      x.row.rowNumber === fuzzyModalRow.row.rowNumber
                        ? { ...x, include: false, duplicateResolution: "MERGE" }
                        : x
                    )
                  );
                  setFuzzyModalRow(null);
                }}
              >
                Merge (keep manual)
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (!fuzzyModalRow) return;
                  setReviewRows((prev) =>
                    prev.map((x) =>
                      x.row.rowNumber === fuzzyModalRow.row.rowNumber
                        ? { ...x, include: true, duplicateResolution: "KEEP_BOTH" }
                        : x
                    )
                  );
                  setFuzzyModalRow(null);
                }}
              >
                Keep both
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Commit imported transactions?"
        description={`This will add ${includedCount} transaction(s) to your ledger in a single atomic database transaction.`}
        confirmLabel="Confirm & import"
        destructive={false}
        loading={commitMutation.isPending}
        onConfirm={() => commitMutation.mutate()}
      />
    </div>
  );
}
