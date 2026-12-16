"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInr } from "@/lib/format/currency";
import type { ApiResponse } from "@/lib/api/response";

export const inputClass = "h-10 w-full rounded-lg border bg-background px-3 text-sm tabular-nums";
export type LoanFields = { principal: string; annualRate: string; tenureMonths: string };
export const defaultLoan: LoanFields = { principal: "1000000", annualRate: "10", tenureMonths: "60" };

export async function loanRequest<T>(action: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
  const response = await fetch("/api/loans/" + action, {
    method, cache: "no-store",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result: ApiResponse<T> = await response.json();
  if ("error" in result) throw new Error(Object.values(result.error.fieldErrors ?? {})[0]?.[0] ?? result.error.message);
  return result.data;
}

export function LoanInputs({ values, onChange, sliders = false }: {
  values: LoanFields; onChange: (values: LoanFields) => void; sliders?: boolean;
}) {
  const [years, setYears] = useState(false);
  const fields = [
    ["principal", "Loan amount (₹)", ".01", "1000000000", ".01", "100000", "100000000", "10000"],
    ["annualRate", "Annual interest rate (%)", "0", "50", ".01", "0", "30", ".1"],
    ["tenureMonths", years ? "Tenure (years)" : "Tenure (months)", years ? ".08333333333333333" : "1", years ? "40" : "480", years ? "any" : "1", years ? "1" : "1", years ? "40" : "480", "1"],
  ] as const;

  return <div className="grid gap-4">
    {sliders && <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={years} onChange={event => setYears(event.target.checked)} /> Enter tenure in years
    </label>}
    {fields.map(([key, label, min, max, step, sliderMin, sliderMax, sliderStep]) => {
      const convert = (value: string) => key === "tenureMonths" && years && value
        ? String(Math.round(Number(value) * 12)) : value;
      const value = key === "tenureMonths" && years && values[key] ? String(Number(values[key]) / 12) : values[key];
      return <div key={key} className="grid gap-2">
        <label className="grid gap-1 text-sm font-medium">{label}
          <input type="number" className={inputClass} required min={min} max={max} step={step} value={value}
            onChange={event => onChange({ ...values, [key]: convert(event.target.value) })} />
        </label>
        {sliders && <input aria-label={label + " slider"} type="range" className="w-full accent-primary"
          min={sliderMin} max={sliderMax} step={sliderStep} value={value || sliderMin}
          onChange={event => onChange({ ...values, [key]: convert(event.target.value) })} />}
      </div>;
    })}
  </div>;
}

export function LoanStats({ values }: { values: Array<[string, string]> }) {
  return <dl className="grid gap-3 sm:grid-cols-2" aria-live="polite">{values.map(([label, value]) =>
    <div key={label} className="rounded-lg border p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
    </div>)}</dl>;
}

export function SaveCalculation({ kind, inputs, userId }: {
  kind: "EMI" | "ELIGIBILITY" | "COMPARISON"; inputs: object; userId: string;
}) {
  const query = useQueryClient();
  const save = useMutation({
    mutationFn: () => loanRequest("calculations", { kind, inputs }),
    onSuccess: () => {
      void query.invalidateQueries({ queryKey: ["loan-calculations", userId] });
      toast.success("Calculation saved");
    },
    onError: error => toast.error(error.message),
  });
  return <Button type="button" variant="outline" disabled={save.isPending} onClick={() => save.mutate()}>
    {save.isPending ? "Saving…" : "Save calculation"}
  </Button>;
}

type Saved = { id: string; kind: string; label: string | null; createdAt: string; inputs: unknown; results: unknown };

export function SavedCalculations({ kind, userId, onLoad }: {
  kind: Saved["kind"]; userId: string; onLoad: (inputs: unknown) => void;
}) {
  const client = useQueryClient();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const queryKey = ["loan-calculations", userId];
  const list = useQuery({ queryKey, queryFn: () => loanRequest<Saved[]>("calculations") });
  const remove = useMutation({
    mutationFn: (id: string) => loanRequest("calculations?id=" + encodeURIComponent(id), undefined, "DELETE"),
    onSuccess: () => { setPendingDelete(null); void client.invalidateQueries({ queryKey }); toast.success("Calculation deleted"); },
    onError: error => toast.error(error.message),
  });
  const rows = (list.data ?? []).filter(row => row.kind === kind);

  return <Card>
    <CardHeader><CardTitle>Saved calculations</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      {list.isPending && <p role="status" className="text-sm text-muted-foreground">Loading saved calculations…</p>}
      {list.isError && <p role="alert" className="text-sm text-danger">{list.error.message} <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button></p>}
      {list.isSuccess && !rows.length && <p className="text-sm text-muted-foreground">Save a calculation to revisit it here.</p>}
      {rows.map(row => <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2">
        <p className="text-sm">{row.label || new Date(row.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
        {pendingDelete === row.id ? <div className="flex flex-wrap items-center gap-2 text-sm">
          Delete this calculation?
          <Button type="button" size="sm" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(row.id)}>Confirm delete</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setPendingDelete(null)}>Cancel</Button>
        </div> : <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onLoad(row.inputs)}>Load inputs</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setPendingDelete(row.id)}>Delete</Button>
        </div>}
      </div>)}
    </CardContent>
  </Card>;
}

export function downloadSchedule(rows: Array<{ month: number; date: string; opening: string; emi: string; principalPaid: string; interestPaid: string; closing: string }>, yearly: boolean) {
  const columns = [yearly ? "Year" : "Month", "Date", "Opening (INR)", "Payment (INR)", "Principal (INR)", "Interest (INR)", "Closing (INR)"];
  const csv = [columns, ...rows.map(row => [row.month, row.date, row.opening, row.emi, row.principalPaid, row.interestPaid, row.closing])]
    .map(row => row.join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "loanwise-amortization-" + (yearly ? "yearly" : "monthly") + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PaymentBreakdown({ principal, interest }: { principal: string; interest: string }) {
  return <p className="flex flex-wrap gap-3 text-sm">
    <span>Principal {formatInr(principal)}</span><span>Interest {formatInr(interest)}</span>
  </p>;
}
