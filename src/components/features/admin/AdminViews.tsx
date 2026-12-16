"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { ApplicationStatus, LoanType } from "@/generated/prisma/enums";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { applicationLabels, documentLabels } from "@/lib/applications/checklist";
import { canReviewDocuments, reviewTransitions } from "@/lib/admin/review";
import type { Application, ApplicationHistory, DocumentItem, Page } from "@/lib/applications/dto";
import { formatInr } from "@/lib/format/currency";
import { appRequest } from "@/components/features/applications/client";
import { inputClass, PageControls, readable, StatusBadge } from "@/components/features/applications/ApplicationsView";

type Item = Application & { user: { id: string; name: string; email: string } };
type Detail = Item & { documents: DocumentItem[]; history: ApplicationHistory[] };
type Stats = {
  distribution: Array<{ status: ApplicationStatus; count: number }>;
  timeseries: Array<{ month: string; count: number }>;
  averageProcessingDays: number | null;
};

function AdminChart({ title, items }: { title: string; items: Array<{ label: string; count: number }> }) {
  const [table, setTable] = useState(false);
  return <Card>
    <CardHeader className="flex flex-wrap justify-between gap-2"><CardTitle>{title}</CardTitle>
      <Button type="button" variant="outline" size="sm" onClick={() => setTable(!table)}>{table ? "View chart" : "View as table"}</Button>
    </CardHeader>
    <CardContent>
      {table ? <table className="w-full text-sm" aria-label={title}>
        <thead><tr><th scope="col" className="text-left">Label</th><th scope="col" className="text-right">Applications</th></tr></thead>
        <tbody>{items.map(row => <tr key={row.label} className="border-t"><th scope="row" className="p-2 text-left font-normal">{row.label}</th><td className="text-right">{row.count}</td></tr>)}</tbody>
      </table> : <div className="h-64 min-w-0" role="group" aria-label={title}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart data={items}><CartesianGrid vertical={false} strokeDasharray="4 4" /><XAxis dataKey="label" tick={{fontSize: 10}} />
            <YAxis width={36} allowDecimals={false} /><Tooltip /><Bar name="Applications" dataKey="count" fill="#4F46E5" radius={4} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>}
    </CardContent>
  </Card>;
}

export function AdminView({ userId }: { userId: string }) {
  const [filters, setFilters] = useState(new URLSearchParams());
  const [page, setPage] = useState(1);
  const stats = useQuery({ queryKey: ["admin-stats", userId], queryFn: () => appRequest<Stats>("admin/stats") });
  const params = new URLSearchParams(filters);
  params.set("page", String(page));
  const list = useQuery({
    queryKey: ["admin-applications", userId, params.toString()],
    queryFn: () => appRequest<Page<Item>>("admin/applications?" + params),
  });
  const distribution = stats.data?.distribution ?? [];
  const count = (status: ApplicationStatus) => distribution.find(row => row.status === status)?.count ?? 0;
  return <div className="space-y-6">
    {stats.isPending && <PageSkeleton />}
    {stats.isError && <p role="alert">{stats.error.message} <Button size="sm" onClick={() => void stats.refetch()}>Retry statistics</Button></p>}
    {stats.data && <>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          ["Total", distribution.reduce((sum, row) => sum + row.count, 0)], ["Submitted", count("SUBMITTED")],
          ["Under review", count("UNDER_REVIEW")], ["Approved", count("APPROVED")], ["Rejected", count("REJECTED")],
          ["Average processing time", stats.data.averageProcessingDays === null ? "—" : stats.data.averageProcessingDays.toFixed(1) + " days"],
        ].map(([label, value]) => <div className="rounded-xl border bg-card p-4" key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <AdminChart title="Applications by status" items={distribution.map(row => ({ label: applicationLabels[row.status], count: row.count }))} />
        <AdminChart title="Applications created by month" items={stats.data.timeseries.map(row => ({ label: row.month, count: row.count }))} />
      </div>
    </>}
    <Card><CardHeader><CardTitle>Application queue</CardTitle></CardHeader><CardContent className="space-y-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
        event.preventDefault();
        const next = new URLSearchParams();
        for (const [key, value] of new FormData(event.currentTarget)) if (typeof value === "string" && value.trim()) next.set(key, value.trim());
        setFilters(next); setPage(1);
      }}>
        <label className="grid gap-1 text-sm">Search<input type="search" name="search" maxLength={100} className={inputClass} placeholder="Applicant, lender, or reference" /></label>
        <label className="grid gap-1 text-sm">Status<select name="status" className={inputClass}><option value="">All statuses</option>
          {Object.values(ApplicationStatus).map(status => <option key={status} value={status}>{applicationLabels[status]}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Loan type<select name="loanType" className={inputClass + " capitalize"}><option value="">All types</option>
          {Object.values(LoanType).map(type => <option key={type} value={type}>{readable(type)}</option>)}
        </select></label>
        <Button type="submit">Apply filters</Button>
      </form>
      {list.isPending && <p role="status">Loading applications…</p>}
      {list.isError && <p role="alert">{list.error.message} <Button size="sm" onClick={() => void list.refetch()}>Retry queue</Button></p>}
      {list.data && <>
        {!list.data.items.length && <p className="text-sm text-muted-foreground">No applications match these filters.</p>}
        {list.data.items.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm">
          <div><p className="font-semibold">{row.user.name} · {row.lenderName}</p><p className="text-muted-foreground">{row.user.email} · {formatInr(row.requestedAmount)}</p></div>
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={row.status} />
            <Link href={"/admin/applications/" + row.id} className={buttonVariants({ size: "sm", variant: "outline" })}>Review</Link>
          </div>
        </div>)}
        <PageControls {...list.data} onPage={setPage} />
      </>}
    </CardContent></Card>
  </div>;
}

export function AdminReviewView({ userId, id }: { userId: string; id: string }) {
  const client = useQueryClient();
  const [status, setStatus] = useState("");
  const [comment, setComment] = useState("");
  const key = ["admin-review", userId, id];
  const query = useQuery({ queryKey: key, queryFn: () => appRequest<Detail>("admin/applications/" + id) });
  function refresh() {
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ["admin-applications", userId] });
    void client.invalidateQueries({ queryKey: ["admin-stats", userId] });
  }
  const update = useMutation({
    mutationFn: () => appRequest("admin/applications/" + id + "/status", "PATCH", { status, comment }),
    onSuccess: () => { setStatus(""); setComment(""); refresh(); toast.success("Review status updated"); },
    onError: err => toast.error(err.message),
  });
  const verify = useMutation({
    mutationFn: (data: { id: string; status: "VERIFIED" | "REJECTED" }) =>
      appRequest("admin/documents/" + data.id + "/verify", "PATCH", { status: data.status }),
    onSuccess: () => { refresh(); toast.success("Document reviewed"); },
    onError: err => toast.error(err.message),
  });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <p role="alert">{query.error.message} <Button onClick={() => void query.refetch()}>Retry</Button></p>;
  const row = query.data;
  const choices = reviewTransitions[row.status];
  return <div className="space-y-5">
    <Link href="/admin" className={buttonVariants({ variant: "outline" })}>Back to review queue</Link>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{row.lenderName}</CardTitle><StatusBadge status={row.status} /></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><strong>Applicant</strong> {row.user.name} · {row.user.email}</p>
          <p className="capitalize">{readable(row.loanType)} loan · {formatInr(row.requestedAmount)} · {row.interestRate}% · {row.tenureMonths} months</p>
          {row.applicationReference && <p><strong>Reference</strong> {row.applicationReference}</p>}
          {row.reviewComment && <p><strong>Latest comment</strong> {row.reviewComment}</p>}
        </CardContent>
      </Card>
      <Card><CardHeader><CardTitle>Update review status</CardTitle></CardHeader>
        <CardContent>
          {choices.length ? <form className="grid gap-3" onSubmit={event => { event.preventDefault(); update.mutate(); }}>
            <label className="grid gap-1 text-sm">Next status<select className={inputClass} required value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">Select status</option>
              {choices.map(item => <option key={item} value={item}>{applicationLabels[item]}</option>)}
            </select></label>
            <label className="grid gap-1 text-sm">Review comment<textarea className="rounded-lg border bg-background p-2" required minLength={3} maxLength={1000}
              value={comment} onChange={event => setComment(event.target.value)} /></label>
            <Button type="submit" disabled={update.isPending}>Update status</Button>
            {update.error && <p role="alert" className="text-sm text-danger">{update.error.message}</p>}
          </form> : <p className="text-sm text-muted-foreground">There are no review transitions for this status.</p>}
        </CardContent>
      </Card>
    </div>
    <Card><CardHeader><CardTitle>Document review</CardTitle></CardHeader><CardContent className="space-y-3">
      {Object.entries(documentLabels).map(([type, label]) => {
        const doc = row.documents.find(item => item.documentType === type);
        return <div key={type} className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
          <div><strong>{label}</strong><p className="text-muted-foreground capitalize">{doc?.fileName || "Awaiting upload"} · {readable(doc?.status ?? "PENDING")}</p></div>
          {doc?.fileName && <div className="flex flex-wrap gap-2">
            <a className={buttonVariants({ variant: "outline", size: "sm" })} href={"/api/admin/documents/" + doc.id + "/download"} target="_blank" rel="noopener noreferrer">Preview</a>
            {canReviewDocuments(row.status) && <>
              <Button type="button" size="sm" variant="outline" disabled={verify.isPending || doc.status === "VERIFIED"} onClick={() => verify.mutate({ id: doc.id, status: "VERIFIED" })}>Verify</Button>
              <Button type="button" size="sm" variant="outline" disabled={verify.isPending || doc.status === "REJECTED"} onClick={() => verify.mutate({ id: doc.id, status: "REJECTED" })}>Reject document</Button>
            </>}
          </div>}
        </div>;
      })}
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Status history</CardTitle></CardHeader><CardContent>
      {row.history.length ? <ol className="space-y-3 border-l pl-4 text-sm">{row.history.map(item => <li key={item.id}>
        <StatusBadge status={item.toStatus} /><p>{item.changedByRole === "ADMIN" ? "Administrator" : "Applicant"} · {new Date(item.createdAt).toLocaleString("en-IN")}</p>
        {item.comment && <p>{item.comment}</p>}
      </li>)}</ol> : <p className="text-sm text-muted-foreground">No status history yet.</p>}
    </CardContent></Card>
  </div>;
}
