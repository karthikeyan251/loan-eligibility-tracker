"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApplicationStatus, LoanType } from "@/generated/prisma/enums";
import { applicationLabels } from "@/lib/applications/checklist";
import type { Application, Page } from "@/lib/applications/dto";
import { formatInr } from "@/lib/format/currency";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { appRequest } from "./client";

export const inputClass = "h-10 w-full rounded-lg border bg-background px-3 text-sm";
const statusTone: Record<ApplicationStatus, string> = {
  DRAFT: "text-muted-foreground", SUBMITTED: "text-info", UNDER_REVIEW: "text-warning",
  ADDITIONAL_DOCUMENTS_REQUIRED: "text-warning", APPROVED: "text-success", REJECTED: "text-danger", CLOSED: "text-muted-foreground",
};

export function readable(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return <Badge variant="outline" className={statusTone[status]}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{applicationLabels[status]}</Badge>;
}

export function PageControls({ page, count, pageSize, onPage }: { page: number; count: number; pageSize: number; onPage: (page: number) => void }) {
  const total = Math.max(1, Math.ceil(count / pageSize));
  return total > 1 || page > 1 ? <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
    <Button type="button" variant="outline" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
    <span>Page {page} of {total}</span>
    <Button type="button" variant="outline" disabled={page >= total} onClick={() => onPage(page + 1)}>Next</Button>
  </div> : null;
}

export function ApplicationForm({ application, pending, error, onSave }: {
  application?: Application; pending: boolean; error?: string; onSave: (data: object) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    onSave({ ...fields, applicationDate: fields.applicationDate || null, applicationReference: fields.applicationReference || null });
  }
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    <label className="grid gap-1 text-sm">Loan type<select name="loanType" className={inputClass + " capitalize"} defaultValue={application?.loanType} required>
      {Object.values(LoanType).map(type => <option key={type} value={type}>{readable(type)}</option>)}
    </select></label>
    <label className="grid gap-1 text-sm">Lender name<input name="lenderName" required minLength={2} maxLength={100} className={inputClass} defaultValue={application?.lenderName} /></label>
    <label className="grid gap-1 text-sm">Requested amount (₹)<input name="requestedAmount" required type="number" min=".01" max="1000000000" step=".01" className={inputClass} defaultValue={application?.requestedAmount} /></label>
    <label className="grid gap-1 text-sm">Annual interest rate (%)<input name="interestRate" required type="number" min="0" max="50" step=".01" className={inputClass} defaultValue={application?.interestRate} /></label>
    <label className="grid gap-1 text-sm">Tenure (months)<input name="tenureMonths" required type="number" min="1" max="480" step="1" className={inputClass} defaultValue={application?.tenureMonths} /></label>
    <label className="grid gap-1 text-sm">Application date<input name="applicationDate" type="date" className={inputClass} defaultValue={application?.applicationDate?.slice(0, 10)} /></label>
    <label className="grid gap-1 text-sm">Lender reference<input name="applicationReference" maxLength={60} className={inputClass} defaultValue={application?.applicationReference ?? ""} /></label>
    {error && <p role="alert" className="self-end text-sm text-danger">{error}</p>}
    <div className="sm:col-span-2 flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Saving…" : application ? "Save changes" : "Create draft"}</Button></div>
  </form>;
}

export function ApplicationsView({ userId }: { userId: string }) {
  const [status, setStatus] = useState("");
  const [filters, setFilters] = useState({ search: "", loanType: "" });
  const [page, setPage] = useState(1);
  const [create, setCreate] = useState(false);
  const client = useQueryClient();
  const params = new URLSearchParams({ page: String(page) });
  if (status) params.set("status", status);
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  const list = useQuery({
    queryKey: ["applications", userId, params.toString()],
    queryFn: () => appRequest<Page<Application> & { statuses: Partial<Record<ApplicationStatus, number>> }>("applications?" + params),
  });
  const save = useMutation({
    mutationFn: (data: object) => appRequest<Application>("applications", "POST", data),
    onSuccess: row => {
      setCreate(false);
      setStatus("DRAFT");
      setFilters({ search: "", loanType: "" });
      setPage(1);
      void client.invalidateQueries({ queryKey: ["applications", userId] });
      toast.success("Draft created for " + row.lenderName);
    },
  });
  const counts = list.data?.statuses;
  return <div className="space-y-5">
    <Button type="button" onClick={() => setCreate(!create)} variant={create ? "outline" : "default"}>{create ? "Cancel" : "New application"}</Button>
    {create && <Card><CardHeader><CardTitle>New loan application</CardTitle></CardHeader>
      <CardContent><ApplicationForm pending={save.isPending} error={save.error?.message} onSave={data => save.mutate(data)} /></CardContent>
    </Card>}
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setFilters({ search: String(data.get("search")).trim(), loanType: String(data.get("loanType")) });
      setPage(1);
    }}>
      <label className="grid gap-1 text-sm">Search applications<input name="search" type="search" placeholder="Lender or reference" maxLength={100} className={inputClass} /></label>
      <label className="grid gap-1 text-sm">Loan type<select name="loanType" className={inputClass + " capitalize"}><option value="">All types</option>
        {Object.values(LoanType).map(type => <option key={type} value={type}>{readable(type)}</option>)}</select></label>
      <Button type="submit" variant="outline">Apply filters</Button>
    </form>
    <div className="flex flex-wrap gap-2" aria-label="Application status filters">
      {["", ...Object.values(ApplicationStatus)].map(value => <Button type="button" size="sm"
        key={value} variant={status === value ? "default" : "outline"} aria-pressed={status === value}
        onClick={() => { setStatus(value); setPage(1); }}>
        {value ? applicationLabels[value as ApplicationStatus] : "All applications"}
        {counts && " (" + (value ? counts[value as ApplicationStatus] ?? 0 : Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)) + ")"}
      </Button>)}
    </div>
    {list.isPending && <PageSkeleton />}
    {list.isError && <p role="alert" className="text-danger">{list.error.message} <Button variant="outline" onClick={() => void list.refetch()}>Retry</Button></p>}
    {list.data && <>
      {list.data.items.length === 0 && <Card><CardContent className="p-5"><p>No applications match. Create a draft or clear your filters.</p></CardContent></Card>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.data.items.map(row => <Card key={row.id}>
          <CardHeader className="flex flex-wrap justify-between gap-2"><CardTitle>{row.lenderName}</CardTitle><StatusBadge status={row.status} /></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="capitalize">{readable(row.loanType)} loan · {formatInr(row.requestedAmount)} · {row.tenureMonths} months</p>
            {row.applicationReference && <p className="break-all font-mono text-muted-foreground">{row.applicationReference}</p>}
            <Link href={"/applications/" + row.id} className={buttonVariants({ variant: "outline", size: "sm" })}>Open application</Link>
          </CardContent>
        </Card>)}
      </div>
      <PageControls {...list.data} onPage={setPage} />
    </>}
  </div>;
}
