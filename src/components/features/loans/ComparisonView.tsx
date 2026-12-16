"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompactInr, formatInr } from "@/lib/format/currency";
import { emiInputSchema, loanCompareSchema } from "@/lib/validators/loan";
import type { calculateComparison } from "@/lib/loans/calculations";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoanInputs, SaveCalculation, SavedCalculations, defaultLoan, inputClass, loanRequest, type LoanFields } from "./LoanControls";

type Scenario = LoanFields & { id: number; label: string };
const tones = ["#4F46E5", "#059669", "#D97706", "#E11D48"];

export function ComparisonView({ userId }: { userId: string }) {
  const params = useSearchParams();
  const [scenarios, setScenarios] = useState<Scenario[]>(() => {
    const candidate = emiInputSchema.safeParse(Object.fromEntries(params));
    return [
      { id: 1, label: "Loan 1", ...(candidate.success ? {
        principal: String(candidate.data.principal), annualRate: String(candidate.data.annualRate), tenureMonths: String(candidate.data.tenureMonths),
      } : defaultLoan) },
      { id: 2, label: "Loan 2", ...defaultLoan },
    ];
  });
  const [nextId, setNextId] = useState(3);
  const [submitted, setSubmitted] = useState<Scenario[] | null>(null);
  const comparison = useMutation({
    mutationFn: (items: Scenario[]) => loanRequest<ReturnType<typeof calculateComparison>>("compare", { scenarios: items }),
  });
  const results = submitted === scenarios ? comparison.data : undefined;
  const bars = results?.map(row => ({ label: row.label, emi: Number(row.emi), interest: Number(row.totalInterest) })) ?? [];
  const term = Math.max(0, ...(results ?? []).map(row => row.balances.length));
  const series = Array.from({ length: term }, (_, index) => ({
    month: index + 1,
    ...Object.fromEntries((results ?? []).map((row, id) => ["loan" + id, Number(row.balances[index]?.closing ?? 0)])),
  }));

  function change(id: number, patch: Partial<Scenario>) {
    setScenarios(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
    comparison.reset();
  }
  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(scenarios);
    comparison.mutate(scenarios);
  }

  return <div className="space-y-6">
    <form onSubmit={run} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {scenarios.map(item => <Card key={item.id}>
          <CardHeader><CardTitle>{item.label || "Loan"}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <label className="grid gap-1 text-sm">Loan name<input className={inputClass} required maxLength={50} value={item.label}
              onChange={event => change(item.id, { label: event.target.value })} /></label>
            <LoanInputs values={item} onChange={patch => change(item.id, patch)} />
            {scenarios.length > 2 && <Button type="button" variant="outline" onClick={() => { setScenarios(current => current.filter(row => row.id !== item.id)); comparison.reset(); }}>Remove {item.label}</Button>}
          </CardContent>
        </Card>)}
      </div>
      <div className="flex flex-wrap gap-2">
        {scenarios.length < 4 && <Button type="button" variant="outline" onClick={() => {
          setScenarios(current => [...current, { id: nextId, label: "Loan " + nextId, ...defaultLoan }]);
          setNextId(nextId + 1);
          comparison.reset();
        }}>Add scenario</Button>}
        <Button type="submit" disabled={comparison.isPending}>{comparison.isPending ? "Comparing…" : "Compare loans"}</Button>
      </div>
      {comparison.isError && <p role="alert" className="text-sm text-danger">{comparison.error.message}</p>}
    </form>
    {results && <Card>
      <CardHeader><CardTitle>Comparison results</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-auto">
          <table className="w-full text-sm tabular-nums" aria-label="Loan comparison">
            <thead><tr>{["Loan", "Monthly EMI", "Total interest", "Total payment", "Interest share"].map((label, index) =>
              <th key={label} scope="col" className={index ? "p-2 text-right" : "p-2 text-left"}>{label}</th>)}</tr></thead>
            <tbody>{results.map((row, index) => <tr key={scenarios[index].id} className="border-t">
              <th scope="row" className="p-2 text-left">{row.label}
                {row.lowestEmi && <span className="ml-2 text-xs text-success">Lowest EMI</span>}
                {row.lowestInterest && <span className="ml-2 text-xs text-success">Lowest interest</span>}
              </th>
              <td className="p-2 text-right">{formatInr(row.emi)}</td><td className="p-2 text-right">{formatInr(row.totalInterest)}</td>
              <td className="p-2 text-right">{formatInr(row.totalPayment)}</td><td className="p-2 text-right">{row.interestPercentOfTotal}%</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div role="group" aria-label="Monthly EMI and total interest by loan" className="h-60 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={bars}><CartesianGrid vertical={false} strokeDasharray="4 4" /><XAxis dataKey="label" />
                <YAxis width={64} tickFormatter={formatCompactInr} /><Tooltip formatter={v => formatInr(String(v ?? 0))} /><Legend />
                <Bar dataKey="emi" name="Monthly EMI" fill={tones[0]} radius={4} isAnimationActive={false} />
                <Bar dataKey="interest" name="Total interest" fill={tones[2]} radius={4} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div role="group" aria-label="Outstanding balance over time" className="h-60 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={series}><CartesianGrid vertical={false} strokeDasharray="4 4" /><XAxis dataKey="month" />
                <YAxis width={64} tickFormatter={formatCompactInr} /><Tooltip formatter={v => formatInr(String(v ?? 0))} /><Legend />
                {results.map((row, index) => <Line key={scenarios[index].id} name={row.label} dataKey={"loan" + index} stroke={tones[index]} dot={false} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <SaveCalculation kind="COMPARISON" inputs={{ scenarios }} userId={userId} />
      </CardContent>
    </Card>}
    <SavedCalculations kind="COMPARISON" userId={userId} onLoad={input => {
      const parsed = loanCompareSchema.safeParse(input);
      if (!parsed.success) return;
      setScenarios(parsed.data.scenarios.map((row, index) => ({
        id: index + 1, label: row.label, principal: String(row.principal),
        annualRate: String(row.annualRate), tenureMonths: String(row.tenureMonths),
      })));
      setNextId(parsed.data.scenarios.length + 1);
      comparison.reset();
    }} />
  </div>;
}
