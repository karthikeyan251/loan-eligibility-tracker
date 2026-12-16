"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { DocumentStatus, DocumentType } from "@/generated/prisma/enums";
import { applicationLabels, documentLabels, editableApplication, missingDocuments, requiredDocuments } from "@/lib/applications/checklist";
import type { Application, ApplicationHistory, DocumentItem, Page } from "@/lib/applications/dto";
import { formatInr } from "@/lib/format/currency";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import { ApplicationForm, inputClass, PageControls, readable, StatusBadge } from "./ApplicationsView";
import { appRequest, notificationKey } from "./client";

type UploadTarget = { applicationId: string; type?: DocumentType; document?: DocumentItem };

function DocumentEditor({ target, onClose, onChanged }: { target: UploadTarget; onClose: () => void; onChanged: () => void }) {
  const mutation = useMutation({
    mutationFn: (data: FormData) => target.document
      ? appRequest("documents/" + target.document.id, "PUT", data)
      : appRequest("applications/" + target.applicationId + "/documents", "POST", data),
    onSuccess: () => {
      onChanged();
      onClose();
      toast.success(target.document ? "Document replaced" : "Document uploaded");
    },
  });
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (target.type) form.set("documentType", target.type);
    mutation.mutate(form);
  }
  return <form onSubmit={upload} className="grid gap-3 rounded-lg border bg-background p-3">
    {target.type ? <p className="text-sm font-medium">{documentLabels[target.type]}</p>
      : <label className="grid gap-1 text-sm">Document type<select name="documentType" className={inputClass}>
        {Object.values(DocumentType).map(type => <option key={type} value={type}>{documentLabels[type]}</option>)}
      </select></label>}
    <label className="grid gap-1 text-sm">Document file
      <input name="file" type="file" required accept=".pdf,.jpg,.jpeg,.png" className="text-sm" />
    </label>
    <p className="text-xs text-muted-foreground">PDF, JPG, or PNG. Up to 5 MB.</p>
    {mutation.error && <p role="alert" className="text-sm text-danger">{mutation.error.message}</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Uploading…" : target.document ? "Replace file" : "Upload file"}</Button>
      <Button type="button" variant="outline" disabled={mutation.isPending} onClick={onClose}>Cancel</Button>
    </div>
  </form>;
}

function FileActions({ item, editable, onReplace, onDelete }: { item: DocumentItem; editable: boolean; onReplace: () => void; onDelete: () => void }) {
  if (!item.fileName) return null;
  const href = "/api/documents/" + item.id + "/download?redirect=1";
  return <div className="flex flex-wrap gap-2">
    <a href={href} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>Preview</a>
    <a href={href + "&download=1"} className={buttonVariants({ variant: "outline", size: "sm" })}>Download</a>
    {editable && item.status !== "VERIFIED" && <>
      <Button type="button" size="sm" variant="outline" onClick={onReplace}>Replace</Button>
      <Button type="button" size="sm" variant="outline" onClick={onDelete}>Delete</Button>
    </>}
  </div>;
}

export function ApplicationDetails({ userId, id }: { userId: string; id: string }) {
  const client = useQueryClient();
  const router = useRouter();
  const [target, setTarget] = useState<UploadTarget | null>(null);
  const [deleteFile, setDeleteFile] = useState<DocumentItem | null>(null);
  const [deleteDraft, setDeleteDraft] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [editing, setEditing] = useState(false);
  const key = ["application", userId, id];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => {
      const application = await appRequest<Application>("applications/" + id);
      const [history, documents] = await Promise.all([
        appRequest<ApplicationHistory[]>("applications/" + id + "/history"),
        appRequest<DocumentItem[]>("applications/" + id + "/documents"),
      ]);
      return { application, history, documents };
    },
  });
  function refresh() {
    void client.invalidateQueries({ queryKey: key });
    void client.invalidateQueries({ queryKey: ["applications", userId] });
    void client.invalidateQueries({ queryKey: ["documents", userId] });
    void client.invalidateQueries({ queryKey: notificationKey(userId) });
    router.refresh();
  }
  const update = useMutation({
    mutationFn: (data: object) => appRequest<Application>("applications/" + id, "PATCH", data),
    onSuccess: row => {
      setEditing(false); setConfirmSubmit(false); setTarget(null); refresh();
      toast.success(row.status === "SUBMITTED" ? "Application submitted" : "Application updated");
    },
    onError: error => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (item: DocumentItem) => appRequest("documents/" + item.id, "DELETE"),
    onSuccess: () => { setDeleteFile(null); refresh(); toast.success("Document deleted"); },
    onError: error => { setDeleteFile(null); toast.error(error.message); },
  });
  const discard = useMutation({
    mutationFn: () => appRequest("applications/" + id, "DELETE"),
    onSuccess: () => { refresh(); router.push("/applications"); toast.success("Draft deleted"); },
    onError: error => { setDeleteDraft(false); toast.error(error.message); },
  });
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <p role="alert" className="text-danger">{query.error.message} <Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></p>;

  const { application, documents, history } = query.data;
  const editable = editableApplication(application.status);
  const missing = missingDocuments(documents);
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-2">
      <Link href="/applications" className={buttonVariants({ variant: "outline" })}>Back to applications</Link>
      {editable && <Button type="button" variant="outline" onClick={() => { setEditing(!editing); update.reset(); }}>{editing ? "Cancel editing" : "Edit application"}</Button>}
      {application.status === "DRAFT" && <>
        <Button type="button" onClick={() => setConfirmSubmit(true)}>Submit application</Button>
        <Button type="button" variant="outline" onClick={() => setDeleteDraft(true)}>Delete draft</Button>
      </>}
    </div>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex flex-wrap justify-between gap-2"><CardTitle>{application.lenderName}</CardTitle><StatusBadge status={application.status} /></CardHeader>
        <CardContent>
          {editing && editable ? <ApplicationForm key={application.updatedAt} application={application} pending={update.isPending} error={update.error?.message}
            onSave={data => update.mutate(data)} />
            : <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {[["Type", readable(application.loanType) + " loan"], ["Requested", formatInr(application.requestedAmount)],
                ["Interest rate", application.interestRate + "%"], ["Tenure", application.tenureMonths + " months"],
                ["Reference", application.applicationReference ?? "—"], ["Application date", application.applicationDate?.slice(0, 10) ?? "—"]]
                .map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-all font-medium">{value}</dd></div>)}
            </dl>}
          {application.reviewComment && <div className="mt-4 rounded-lg border p-3 text-sm"><strong>Review comment</strong><p>{application.reviewComment}</p></div>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Status timeline</CardTitle></CardHeader>
        <CardContent>
          {history.length ? <ol className="space-y-3 border-l pl-4">{history.map(event => <li key={event.id} className="text-sm">
            <div className="flex flex-wrap gap-2"><StatusBadge status={event.toStatus} /><span className="text-muted-foreground">{new Date(event.createdAt).toLocaleString("en-IN")}</span></div>
            <p className="my-1 text-muted-foreground">{event.changedByRole === "ADMIN" ? "Administrator" : event.changedById === userId ? "You" : "Applicant"}
              {event.fromStatus && " · From " + applicationLabels[event.fromStatus]}</p>
            {event.comment && <p>{event.comment}</p>}
          </li>)}</ol> : <p className="text-sm text-muted-foreground">No status changes recorded yet.</p>}
        </CardContent>
      </Card>
    </div>
    <Card>
      <CardHeader><CardTitle>Document checklist</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <label className="grid gap-2 text-sm">{requiredDocuments.length - missing.length} of {requiredDocuments.length} required documents uploaded
          <progress className="w-full accent-primary" max={requiredDocuments.length} value={requiredDocuments.length - missing.length} />
        </label>
        {Object.values(DocumentType).map(type => {
          const item = documents.find(row => row.documentType === type);
          return <div key={type} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div><strong className="text-sm">{documentLabels[type]}</strong>
              <p className="text-xs text-muted-foreground">{readable(item?.status ?? "PENDING")}{requiredDocuments.includes(type) ? " · Required" : " · Optional"}{item?.fileName && " · " + item.fileName}</p>
            </div>
            {item?.fileName ? <FileActions item={item} editable={editable}
              onReplace={() => setTarget({ applicationId: id, type, document: item })} onDelete={() => setDeleteFile(item)} />
              : editable && <Button type="button" size="sm" variant="outline" onClick={() => setTarget({ applicationId: id, type })}>Upload {documentLabels[type].toLowerCase()}</Button>}
          </div>;
        })}
        {target && <DocumentEditor key={target.document?.id ?? target.type} target={target} onClose={() => setTarget(null)} onChanged={refresh} />}
      </CardContent>
    </Card>
    <ConfirmDialog open={confirmSubmit} onOpenChange={setConfirmSubmit} title="Submit application?"
      description={missing.length ? "Missing required documents: " + missing.map(type => documentLabels[type]).join(", ") + ". You can submit with these missing. Submitting locks the draft in LoanWise." : "Submitting records this application as submitted in LoanWise and locks the draft."}
      confirmLabel={missing.length ? "Submit with missing documents" : "Confirm submission"} destructive={false} loading={update.isPending}
      onConfirm={() => update.mutate({ submit: true, acknowledgeMissingDocuments: missing.length > 0 })} />
    <ConfirmDialog open={Boolean(deleteFile)} onOpenChange={open => { if (!open) setDeleteFile(null); }} title="Delete document?"
      description="This removes the uploaded file from this application." confirmLabel="Delete document" loading={remove.isPending}
      onConfirm={() => { if (deleteFile) remove.mutate(deleteFile); }} />
    <ConfirmDialog open={deleteDraft} onOpenChange={setDeleteDraft} title="Delete loan draft?"
      description="This deletes the draft and its uploaded documents." confirmLabel="Delete draft" loading={discard.isPending}
      onConfirm={() => discard.mutate()} />
  </div>;
}

type ListedDocument = DocumentItem & { application: Pick<Application, "lenderName" | "loanType" | "status"> };

export function DocumentsView({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState({ type: "", status: "" });
  const [target, setTarget] = useState<UploadTarget | null>(null);
  const [deleteFile, setDeleteFile] = useState<DocumentItem | null>(null);
  const [picker, setPicker] = useState(false);
  const [pickerPage, setPickerPage] = useState(1);
  const [applicationId, setApplicationId] = useState("");
  const queryString = new URLSearchParams({ page: String(page) });
  for (const [key, value] of Object.entries(filter)) if (value) queryString.set(key, value);
  const list = useQuery({
    queryKey: ["documents", userId, queryString.toString()],
    queryFn: () => appRequest<Page<ListedDocument>>("documents?" + queryString),
  });
  const applications = useQuery({
    queryKey: ["applications", userId, "upload-picker", pickerPage],
    queryFn: () => appRequest<Page<Application>>("applications?page=" + pickerPage),
    enabled: picker,
  });
  function refresh(id: string) {
    void client.invalidateQueries({ queryKey: ["documents", userId] });
    void client.invalidateQueries({ queryKey: ["application", userId, id] });
  }
  const remove = useMutation({
    mutationFn: (item: DocumentItem) => appRequest("documents/" + item.id, "DELETE"),
    onSuccess: (_, item) => { refresh(item.applicationId); setDeleteFile(null); toast.success("Document deleted"); },
    onError: error => { setDeleteFile(null); toast.error(error.message); },
  });
  return <div className="space-y-5">
    <Button type="button" onClick={() => setPicker(!picker)}>{picker ? "Close application picker" : "Upload a document"}</Button>
    {picker && <Card><CardHeader><CardTitle>Choose an application</CardTitle></CardHeader><CardContent className="space-y-3">
      {applications.isPending && <p role="status">Loading applications…</p>}
      {applications.isError && <p role="alert">{applications.error.message}</p>}
      {applications.data && <>
        <label className="grid gap-1 text-sm">Application<select className={inputClass} value={applicationId} onChange={event => setApplicationId(event.target.value)}>
          <option value="">Select an editable application</option>
          {applications.data.items.filter(row => editableApplication(row.status)).map(row =>
            <option key={row.id} value={row.id}>{row.lenderName} · {readable(row.loanType)} · {formatInr(row.requestedAmount)}</option>)}
        </select></label>
        <PageControls {...applications.data} onPage={value => { setPickerPage(value); setApplicationId(""); }} />
        {!applications.data.items.length && <Link href="/applications" className="text-primary underline">Create an application first</Link>}
        <Button type="button" disabled={!applicationId} onClick={() => { setTarget({ applicationId }); setPicker(false); }}>Continue to upload</Button>
      </>}
    </CardContent></Card>}
    {target && <DocumentEditor key={target.document?.id ?? target.applicationId} target={target}
      onClose={() => setTarget(null)} onChanged={() => refresh(target.applicationId)} />}
    <div className="flex flex-wrap gap-3">
      <label className="grid gap-1 text-sm">Document type<select className={inputClass} value={filter.type}
        onChange={event => { setFilter({ ...filter, type: event.target.value }); setPage(1); }}>
        <option value="">All types</option>{Object.values(DocumentType).map(type => <option key={type} value={type}>{documentLabels[type]}</option>)}
      </select></label>
      <label className="grid gap-1 text-sm">Document status<select className={inputClass + " capitalize"} value={filter.status}
        onChange={event => { setFilter({ ...filter, status: event.target.value }); setPage(1); }}>
        <option value="">All statuses</option>{Object.values(DocumentStatus).map(status => <option key={status} value={status}>{readable(status)}</option>)}
      </select></label>
    </div>
    {list.isPending && <PageSkeleton />}
    {list.isError && <p role="alert" className="text-danger">{list.error.message} <Button type="button" variant="outline" onClick={() => void list.refetch()}>Retry</Button></p>}
    {list.data && <>
      {!list.data.items.length && <p className="rounded-lg border p-5">No documents match these filters.</p>}
      {Object.entries(Object.groupBy(list.data.items, item => item.applicationId)).map(([id, items]) => items && <Card key={id}>
        <CardHeader><CardTitle><Link href={"/applications/" + id} className="underline">{items[0].application.lenderName}</Link></CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {items.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-3 border-t pt-3">
            <div><strong>{documentLabels[item.documentType]}</strong><p className="text-xs text-muted-foreground">{item.fileName || "Awaiting upload"} · {readable(item.status)}</p></div>
            <FileActions item={item} editable={editableApplication(item.application.status)}
              onReplace={() => setTarget({ applicationId: id, type: item.documentType, document: item })} onDelete={() => setDeleteFile(item)} />
          </div>)}
        </CardContent>
      </Card>)}
      <PageControls {...list.data} onPage={setPage} />
    </>}
    <ConfirmDialog open={Boolean(deleteFile)} onOpenChange={open => { if (!open) setDeleteFile(null); }} title="Delete document?"
      description="This removes the uploaded file from this application." confirmLabel="Delete document" loading={remove.isPending}
      onConfirm={() => { if (deleteFile) remove.mutate(deleteFile); }} />
  </div>;
}
