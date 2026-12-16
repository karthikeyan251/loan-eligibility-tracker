"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { DisclaimerBanner } from "@/components/shared/DisclaimerBanner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmploymentType, LoanType } from "@/generated/prisma/enums";
import { ELIGIBILITY_RULES as rules } from "@/config/eligibility-rules";
import { formatInr } from "@/lib/format/currency";
import { eligibilityInputSchema } from "@/lib/validators/loan";
import type { calculateAffordability } from "@/lib/finance/affordability";
import { LoanInputs, LoanStats, SaveCalculation, SavedCalculations, defaultLoan, inputClass, loanRequest } from "./LoanControls";

type Result = ReturnType<typeof calculateAffordability>;
type Suggestions = {
  income: string | null; incomeCount: number; emi: string | null; emiCount: number;
  profile: { monthlyIncome: string | null; existingMonthlyEmi: string; otherMonthlyObligations: string; employmentType: string | null } | null;
};
type Fields = {
  monthlyIncome: string; existingMonthlyEmi: string; otherMonthlyObligations: string; employmentType: string;
  desiredAmount: string; annualRate: string; tenureMonths: string; confirmIncome: boolean; confirmEmi: boolean;
};

function pretty(value: string) {
  return value.toLowerCase().replaceAll("_", " ");
}

function EligibilityMeter({ result }: { result: Result }) {
  const percent = Number(result.emiToIncomeRatio);
  return <div className="space-y-2">
    <div className="flex flex-wrap justify-between gap-2 text-sm"><strong>Repayment-to-income ratio</strong><span>{result.emiToIncomeRatio}%</span></div>
    <div role="meter" aria-label="Repayment-to-income ratio" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.min(percent, 100)} aria-valuetext={result.emiToIncomeRatio + "%, " + result.status}
      className="relative flex h-3 rounded-full bg-rose-500">
      <span className="rounded-l-full bg-emerald-500" style={{ width: rules.comfortable + "%" }} />
      <span className="bg-amber-400" style={{ width: (rules.moderate - rules.comfortable) + "%" }} />
      <span aria-hidden="true" className="absolute top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-foreground ring-1 ring-background"
        style={{ left: "clamp(0px, " + Math.min(percent, 100) + "%, calc(100% - 4px))" }} />
    </div>
    <Badge variant="outline" className={result.status === "Comfortable" ? "text-success" : result.status === "Moderate" ? "text-warning" : "text-danger"}>{result.status}</Badge>
  </div>;
}

function EligibilityForm({ userId, suggestions }: { userId: string; suggestions?: Suggestions }) {
  const profile = suggestions?.profile;
  const [fields, setFields] = useState<Fields>({
    monthlyIncome: suggestions?.income ?? profile?.monthlyIncome ?? "",
    existingMonthlyEmi: suggestions?.emi ?? profile?.existingMonthlyEmi ?? "0",
    otherMonthlyObligations: profile?.otherMonthlyObligations ?? "0",
    employmentType: profile?.employmentType ?? "",
    desiredAmount: defaultLoan.principal, annualRate: defaultLoan.annualRate, tenureMonths: defaultLoan.tenureMonths,
    confirmIncome: false, confirmEmi: false,
  });
  const [submitted, setSubmitted] = useState<Fields | null>(null);
  const [showDraft, setShowDraft] = useState(false);
  const inputs = (values: Fields) => ({ ...values, employmentType: values.employmentType || undefined });
  const estimate = useMutation({ mutationFn: (values: Fields) => loanRequest<Result>("eligibility", inputs(values)) });
  const draft = useMutation({
    mutationFn: (details: { lenderName: string; loanType: string }) =>
      loanRequest<{ id: string; status: string }>("draft", { ...inputs(fields), ...details }),
    onSuccess: () => toast.success("Draft application created"),
  });
  const result = submitted === fields ? estimate.data : undefined;

  function change(patch: Partial<Fields>) {
    setFields(current => ({ ...current, ...patch }));
    estimate.reset();
    setShowDraft(false);
    draft.reset();
  }

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(fields);
    estimate.mutate(fields);
  }

  function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const details = new FormData(event.currentTarget);
    draft.mutate({ lenderName: String(details.get("lenderName")), loanType: String(details.get("loanType")) });
  }

  return <div className="space-y-6">
    <DisclaimerBanner />
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Your finances and loan terms</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={run} className="grid gap-4">
            <label className="grid gap-1 text-sm">Monthly income (₹)
              <input required type="number" min=".01" max="100000000" step=".01" className={inputClass} value={fields.monthlyIncome}
                onChange={event => change({ monthlyIncome: event.target.value, confirmIncome: false })} />
            </label>
            {suggestions?.income !== null && suggestions?.income !== undefined ? <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>Suggested income {formatInr(suggestions.income)} from {suggestions.incomeCount} qualifying credits in the last three complete months.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => change({ monthlyIncome: suggestions.income ?? "", confirmIncome: false })}>Use income suggestion</Button>
            </div> : <p className="text-xs text-muted-foreground">Enter your confirmed income. Saved profile income is used when available.</p>}
            <label className="flex items-center gap-2 text-sm"><input required type="checkbox" checked={fields.confirmIncome}
              onChange={event => change({ confirmIncome: event.target.checked })} /> I confirm my monthly income</label>
            <label className="grid gap-1 text-sm">Existing monthly EMIs (₹)
              <input required type="number" min="0" max="100000000" step=".01" className={inputClass} value={fields.existingMonthlyEmi}
                onChange={event => change({ existingMonthlyEmi: event.target.value, confirmEmi: false })} />
            </label>
            {suggestions?.emi !== null && suggestions?.emi !== undefined && <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>Detected possible EMIs {formatInr(suggestions.emi)} across {suggestions.emiCount} payment patterns.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => change({ existingMonthlyEmi: suggestions.emi ?? "", confirmEmi: false })}>Use EMI suggestion</Button>
            </div>}
            <label className="flex items-center gap-2 text-sm"><input required type="checkbox" checked={fields.confirmEmi}
              onChange={event => change({ confirmEmi: event.target.checked })} /> I confirm my existing monthly EMIs</label>
            <label className="grid gap-1 text-sm">Other monthly obligations (₹)
              <input required type="number" min="0" max="100000000" step=".01" className={inputClass} value={fields.otherMonthlyObligations}
                onChange={event => change({ otherMonthlyObligations: event.target.value })} />
            </label>
            <label className="grid gap-1 text-sm">Employment type
              <select className={inputClass + " capitalize"} value={fields.employmentType} onChange={event => change({ employmentType: event.target.value })}>
                <option value="">Select employment type</option>
                {Object.values(EmploymentType).map(value => <option key={value} value={value}>{pretty(value)}</option>)}
              </select>
            </label>
            <LoanInputs values={{ principal: fields.desiredAmount, annualRate: fields.annualRate, tenureMonths: fields.tenureMonths }}
              onChange={values => change({ desiredAmount: values.principal, annualRate: values.annualRate, tenureMonths: values.tenureMonths })} />
            <Button type="submit" disabled={estimate.isPending || !fields.confirmIncome || !fields.confirmEmi}>
              {estimate.isPending ? "Calculating…" : "Estimate eligibility"}
            </Button>
            {estimate.isError && <p role="alert" className="text-sm text-danger">{estimate.error.message}</p>}
          </form>
        </CardContent>
      </Card>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Estimated affordability</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {result ? <>
              <EligibilityMeter result={result} />
              <LoanStats values={[
                ["New EMI", formatInr(result.newEmi)], ["Total monthly repayments", formatInr(result.totalEmi)],
                ["Remaining monthly income", formatInr(result.remainingIncome)], ["Estimated loan at comfortable limit", formatInr(result.maximumAffordableLoan)],
              ]} />
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>Existing EMIs and other obligations account for {formatInr(result.totalExistingEmi)} each month.</li>
                <li>Total monthly repayments use {result.emiToIncomeRatio}% of the income you confirmed. The comfortable range is up to {rules.comfortable}%.</li>
                {result.belowLivingBuffer && <li className="text-danger">Remaining income falls below the {formatInr(result.minimumLivingBuffer)} living buffer.</li>}
              </ul>
              <div className="flex flex-wrap gap-2">
                <SaveCalculation kind="ELIGIBILITY" inputs={inputs(fields)} userId={userId} />
                {!showDraft && <Button type="button" variant="outline" onClick={() => setShowDraft(true)}>Start application from this estimate</Button>}
              </div>
              {showDraft && (draft.isSuccess ? <p role="status" className="text-sm">Draft created. <Link href={"/applications/" + draft.data.id} className="text-primary underline">Open the application</Link>.</p>
                : <form onSubmit={createDraft} className="grid gap-3 rounded-lg border p-3">
                  <label className="grid gap-1 text-sm">Loan type<select name="loanType" className={inputClass + " capitalize"} required>
                    {Object.values(LoanType).map(value => <option key={value} value={value}>{pretty(value)}</option>)}
                  </select></label>
                  <label className="grid gap-1 text-sm">Lender name<input name="lenderName" required minLength={2} maxLength={100} className={inputClass} /></label>
                  <Button type="submit" disabled={draft.isPending}>{draft.isPending ? "Creating…" : "Create draft"}</Button>
                  {draft.isError && <p role="alert" className="text-sm text-danger">{draft.error.message}</p>}
                </form>)}
            </> : <p className="text-sm text-muted-foreground">Confirm your income and monthly EMIs, then submit the form to see the estimate.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>How we estimate</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>We divide your existing EMIs, other obligations, and estimated new EMI by your confirmed monthly income.</p>
            <p>Comfortable up to {rules.comfortable}%. Moderate above {rules.comfortable}% up to {rules.moderate}%. High repayment burden above {rules.moderate}%.</p>
            <p>The minimum living buffer is {rules.livingBuffer}% of confirmed income.</p>
          </CardContent>
        </Card>
      </div>
    </div>
    <SavedCalculations kind="ELIGIBILITY" userId={userId} onLoad={input => {
      const parsed = eligibilityInputSchema.safeParse(input);
      if (!parsed.success) return;
      const value = parsed.data;
      change({
        monthlyIncome: String(value.monthlyIncome), existingMonthlyEmi: String(value.existingMonthlyEmi),
        otherMonthlyObligations: String(value.otherMonthlyObligations), employmentType: value.employmentType ?? "",
        desiredAmount: String(value.desiredAmount), annualRate: String(value.annualRate), tenureMonths: String(value.tenureMonths),
        confirmIncome: false, confirmEmi: false,
      });
    }} />
  </div>;
}

export function EligibilityView({ userId }: { userId: string }) {
  const suggestions = useQuery({ queryKey: ["loan-suggestions", userId], queryFn: () => loanRequest<Suggestions>("suggestions") });
  if (suggestions.isPending) return <><DisclaimerBanner /><p role="status" className="py-4 text-sm">Loading income and EMI suggestions…</p></>;
  return <>
    {suggestions.isError && <p role="alert" className="pb-3 text-sm text-danger">Suggestions could not be loaded. You can enter your figures manually.</p>}
    <EligibilityForm userId={userId} suggestions={suggestions.data} />
  </>;
}
