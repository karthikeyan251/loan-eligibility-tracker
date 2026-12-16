"use client";

import { useDateRangePreference } from "@/hooks/useDateRangePreference";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, IndianRupee, TrendingDown, TrendingUp } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { CATEGORY_LABELS, PAYMENT_METHOD_LABELS, TRANSACTION_TYPE_LABELS } from "@/config/categories";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatCompactInr, formatInr } from "@/lib/format/currency";
import type { getAnalytics } from "@/lib/analytics/service";

type Report = Awaited<ReturnType<typeof getAnalytics>>;
type ChartRow = { label: string; amount: string } | { label: string; income: string; expense: string };
const palette = ["#4F46E5", "#059669", "#F59E0B", "#0EA5E9", "#E11D48", "#8B5CF6", "#14B8A6", "#F97316", "#64748B"];
const inputStyle = "h-10 rounded-lg border bg-background px-3 text-sm";

function ChartCard({ title, rows, kind }: { title: string; rows: ChartRow[]; kind: "flow" | "pie" | "line" | "bar" }) {
  const [asTable, setAsTable] = useState(false);
  const flow = kind === "flow";
  const data = rows.map(row => "amount" in row
    ? { label: row.label, amount: Number(row.amount) }
    : { label: row.label, income: Number(row.income), expense: Number(row.expense) });
  const tip = <Tooltip formatter={value => formatInr(String(value ?? 0))}
    contentStyle={{ background: "var(--card)", color: "var(--foreground)", borderRadius: 8, borderColor: "var(--border)" }} />;
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{title}</CardTitle>
        {rows.length > 0 && <Button size="sm" variant="outline" onClick={() => setAsTable(!asTable)}>
          {asTable ? "View chart" : "View as table"}
        </Button>}
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No matching transactions.</p>
        : asTable ? <div className="max-h-72 overflow-auto">
          <table className="w-full text-sm" aria-label={title}>
            <thead><tr><th scope="col" className="p-2 text-left">{flow || kind === "line" ? "Period" : "Name"}</th>
              {flow ? <><th scope="col" className="p-2 text-right">Income</th><th scope="col" className="p-2 text-right">Expenses</th></>
                : <th scope="col" className="p-2 text-right">Amount</th>}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.label} className="border-t">
              <th scope="row" className="p-2 text-left font-normal">{row.label}</th>
              {"amount" in row ? <td className="p-2 text-right tabular-nums">{formatInr(row.amount)}</td>
                : <><td className="p-2 text-right tabular-nums">{formatInr(row.income)}</td>
                  <td className="p-2 text-right tabular-nums">{formatInr(row.expense)}</td></>}
            </tr>)}</tbody>
          </table>
        </div> : <div role="group" aria-label={title} className="h-64 min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {kind === "pie" ? <PieChart>{tip}<Legend />
              <Pie data={data} dataKey="amount" nameKey="label" innerRadius="45%" outerRadius="75%" isAnimationActive={false}>
                {data.map((row, index) => <Cell key={row.label} fill={palette[index % palette.length]} />)}
              </Pie>
            </PieChart> : kind === "line" ? <LineChart data={data}>
              <CartesianGrid vertical={false} strokeDasharray="4 4" /><XAxis dataKey="label" />
              <YAxis tickFormatter={formatCompactInr} width={64} />{tip}
              <Line type="linear" name="Expenses" dataKey="amount" stroke="#E11D48" strokeWidth={2} isAnimationActive={false} />
            </LineChart> : <BarChart data={data}>
              <CartesianGrid vertical={false} strokeDasharray="4 4" /><XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tickFormatter={formatCompactInr} width={64} />{tip}
              {flow ? <><Legend /><Bar dataKey="income" name="Income" fill="#059669" radius={4} isAnimationActive={false} />
                <Bar dataKey="expense" name="Expenses" fill="#E11D48" radius={4} isAnimationActive={false} /></>
                : <Bar dataKey="amount" name="Amount" fill="#4F46E5" radius={4} isAnimationActive={false} />}
            </BarChart>}
          </ResponsiveContainer>
        </div>}
      </CardContent>
    </Card>
  );
}

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>);
}

function monthValue() {
  return new Date().toISOString().slice(0, 7);
}

function monthRange(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new URLSearchParams({
    preset: "custom",
    from: value + "-01",
    to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
    groupBy: "day",
  }).toString();
}

export function AnalyticsView({ userId, dashboard = false }: { userId: string; dashboard?: boolean }) {
  const [month, setMonth] = useState(monthValue);
  const [defaultRange] = useDateRangePreference(userId);
  const [requestedPreset, setPreset] = useState<string | null>(null);
  const [filters, setFilters] = useState<string | null>(null);
  const preset = requestedPreset ?? defaultRange;
  const queryString = dashboard ? monthRange(month) : filters ?? "preset=" + defaultRange + "&groupBy=day";
  const endpoint = "/api/analytics/summary?" + queryString;
  const { data, isPending, isError, error, refetch } = useQuery({
    queryKey: ["analytics", userId, queryString],
    queryFn: async (): Promise<Report> => {
      const response = await fetch(endpoint);
      const payload: { data?: Report; error?: { message: string } } = await response.json();
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? "Unable to load analytics.");
      return payload.data;
    },
  });

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value) values.set(key, value);
    }
    setFilters(values.toString());
  }

  return <section className="space-y-6" aria-label="Cash-flow analytics">
    {dashboard ? <label className="flex w-fit items-center gap-3 text-sm font-medium">
      Dashboard month <input type="month" className={inputStyle} value={month}
        onChange={event => { if (event.target.value) setMonth(event.target.value); }} />
    </label> : <form onSubmit={apply} className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
      <label className="grid gap-1 text-sm">Date range<select name="preset" className={inputStyle} value={preset} onChange={event => setPreset(event.target.value)}>
        <option value="daily">Today</option><option value="weekly">Last 7 days</option>
        <option value="monthly">This month</option><option value="custom">Custom</option>
      </select></label>
      {preset === "custom" && <>
        <label className="grid gap-1 text-sm">From<input required type="date" name="from" className={inputStyle} /></label>
        <label className="grid gap-1 text-sm">To<input required type="date" name="to" className={inputStyle} /></label>
      </>}
      <label className="grid gap-1 text-sm">Category<select name="category" className={inputStyle}><option value="">All categories</option>{options(CATEGORY_LABELS)}</select></label>
      <label className="grid gap-1 text-sm">Payment method<select name="paymentMethod" className={inputStyle}><option value="">All methods</option>{options(PAYMENT_METHOD_LABELS)}</select></label>
      <label className="grid gap-1 text-sm">Type<select name="type" className={inputStyle}><option value="">All types</option>{options(TRANSACTION_TYPE_LABELS)}</select></label>
      <label className="grid gap-1 text-sm">Group cash flow by<select name="groupBy" className={inputStyle}><option value="day">Day</option><option value="week">Week</option><option value="month">Month</option></select></label>
      <Button type="submit">Apply filters</Button>
      {data && <a className={buttonVariants({ variant: "outline" })} href={endpoint + "&export=csv"}>Export analytics CSV</a>}
    </form>}
    <p className="text-sm text-muted-foreground">Cash flow is calculated from recorded income minus expenses. It differs from your bank balance. Own-account transfers are excluded.</p>
    {isError ? <div className="flex flex-wrap items-center gap-3" role="alert">
      <p>{error.message}</p><Button variant="outline" onClick={() => void refetch()}>Try again</Button>
    </div> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-live="polite">
        <StatCard loading={isPending} label="Income" value={data ? formatInr(data.summary.incomeTotal) : null} deltaPercent={data?.delta.income} icon={TrendingUp} iconTone="success" />
        <StatCard loading={isPending} label="Expenses" value={data ? formatInr(data.summary.expenseTotal) : null} deltaPercent={data?.delta.expense} icon={TrendingDown} iconTone="danger" />
        <StatCard loading={isPending} label="Recorded EMI payments" value={data ? formatInr(data.summary.emi) : null} deltaPercent={data?.delta.emi} icon={IndianRupee} iconTone="warning" />
        <StatCard loading={isPending} label="Remaining cash flow" value={data ? formatInr(data.summary.netCashFlow) : null} deltaPercent={data?.delta.cashFlow} icon={BarChart3} />
      </div>
      {data && <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Income vs expenses" rows={data["income-vs-expense"]} kind="flow" />
        <ChartCard title="Transaction totals by category" rows={data.category} kind="pie" />
        {!dashboard && <>
          <ChartCard title="Monthly spending" rows={data.trend} kind="line" />
          <ChartCard title="Transaction totals by payment method" rows={data["payment-methods"]} kind="bar" />
          <ChartCard title="Top five spending descriptions" rows={data.merchants} kind="bar" />
        </>}
      </div>}
    </>}
  </section>;
}
