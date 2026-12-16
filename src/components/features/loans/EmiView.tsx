"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { emiInputSchema } from "@/lib/validators/loan";
import { formatInr } from "@/lib/format/currency";
import type { emiReport } from "@/lib/loans/calculations";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoanInputs, LoanStats, PaymentBreakdown, SaveCalculation, SavedCalculations, defaultLoan, downloadSchedule, loanRequest } from "./LoanControls";

export function EmiView({ userId }: { userId: string }) {
  const [values, setValues] = useState(defaultLoan);
  const [settled, setSettled] = useState(defaultLoan);
  const [yearly, setYearly] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(values), 250);
    return () => clearTimeout(timer);
  }, [values]);

  const validate = (terms: typeof values) => emiInputSchema.safeParse({ ...terms, annualRate: terms.annualRate === "" ? undefined : terms.annualRate });
  const ready = validate(values);
  const query = useQuery({
    queryKey: ["loan-emi", userId, settled],
    enabled: validate(settled).success,
    queryFn: () => loanRequest<ReturnType<typeof emiReport>>("emi", settled),
  });
  const report = ready.success && values === settled ? query.data : undefined;
  const rows = report ? (yearly ? report.yearly : report.monthly) : [];
  const principal = report?.monthly[0].opening ?? values.principal;
  const compare = new URLSearchParams(values);

  return <div className="space-y-6">
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Loan terms</CardTitle></CardHeader>
        <CardContent><LoanInputs values={values} onChange={setValues} sliders /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Estimated payment</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {!ready.success && <p role="alert" className="text-sm text-danger">{ready.error.issues[0]?.message}</p>}
          {query.isError && values === settled && ready.success && <p role="alert" className="text-sm text-danger">{query.error.message} <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Retry</Button></p>}
          {!report && ready.success && !query.isError && <p role="status" className="text-sm text-muted-foreground">Calculating payments…</p>}
          {report && <>
            <LoanStats values={[["Monthly EMI", formatInr(report.emi)], ["Total interest", formatInr(report.totalInterest)], ["Total payment", formatInr(report.totalPayment)], ["Interest share", report.interestPercentOfTotal + "%"]]} />
            <div aria-label="Principal and interest breakdown" role="group" className="h-48 min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <PieChart><Tooltip formatter={value => formatInr(String(value ?? 0))} />
                  <Pie data={[{ name: "Principal", amount: Number(principal) }, { name: "Interest", amount: Number(report.totalInterest) }]}
                    dataKey="amount" nameKey="name" innerRadius="48%" outerRadius="80%" isAnimationActive={false}>
                    <Cell fill="#4F46E5" /><Cell fill="#F59E0B" />
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <PaymentBreakdown principal={principal} interest={report.totalInterest} />
            <div className="flex flex-wrap gap-2">
              <SaveCalculation kind="EMI" inputs={values} userId={userId} />
              <Link className={buttonVariants({ variant: "outline" })} href={"/loan-comparison?" + compare}>Add to comparison</Link>
            </div>
          </>}
        </CardContent>
      </Card>
    </div>
    {report && <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Amortization schedule</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={yearly} onChange={event => setYearly(event.target.checked)} /> Group by year</label>
          <Button type="button" size="sm" variant="outline" onClick={() => downloadSchedule(rows, yearly)}>Download CSV</Button>
        </div>
      </CardHeader>
      <CardContent className="max-h-96 overflow-auto">
        <table className="w-full text-sm tabular-nums" aria-label="Amortization schedule">
          <thead className="sticky top-0 bg-card"><tr>
            {[yearly ? "Year" : "Month", "Expected date", "Opening", "Payment", "Principal", "Interest", "Closing"].map((label, index) =>
              <th className={index < 2 ? "p-2 text-left" : "p-2 text-right"} key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{rows.map(row => <tr key={row.month} className="border-t">
            <th className="p-2 text-left" scope="row">{row.month}</th><td className="p-2 whitespace-nowrap">{row.date}</td>
            {[row.opening, row.emi, row.principalPaid, row.interestPaid, row.closing].map((value, index) =>
              <td className="p-2 text-right whitespace-nowrap" key={index}>{formatInr(value)}</td>)}
          </tr>)}</tbody>
        </table>
      </CardContent>
    </Card>}
    <SavedCalculations kind="EMI" userId={userId} onLoad={input => {
      const parsed = emiInputSchema.safeParse(input);
      if (parsed.success) setValues({ principal: String(parsed.data.principal), annualRate: String(parsed.data.annualRate), tenureMonths: String(parsed.data.tenureMonths) });
    }} />
  </div>;
}
