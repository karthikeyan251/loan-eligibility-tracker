import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Calculator,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  Landmark,
  Lock,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DemoBadge } from "@/components/shared/DemoBadge";
import { DisclaimerBanner } from "@/components/shared/DisclaimerBanner";
import { MoneyText } from "@/components/shared/MoneyText";
import { StatCard } from "@/components/shared/StatCard";

const FEATURES = [
  {
    icon: Wallet,
    title: "Cash Flow Tracking",
    description:
      "Log INR income and expenses across UPI, cards, cash, and bank transfers with clean category views.",
  },
  {
    icon: FileSpreadsheet,
    title: "Statement Import",
    description:
      "Upload CSV, XLSX, or PDF statements with column mapping, own-account transfer detection, and duplicate prevention.",
  },
  {
    icon: BarChart3,
    title: "Financial Analytics",
    description:
      "Spot monthly spending trends, top merchants, and payment-method splits reconciled directly to your ledger.",
  },
  {
    icon: Sparkles,
    title: "Loan Eligibility Estimate",
    description:
      "Confirm your income and existing EMIs to estimate your EMI-to-income ratio and comfortable borrowing capacity.",
  },
  {
    icon: Calculator,
    title: "EMI & Loan Comparison",
    description:
      "Explore interactive amortization schedules and compare up to 4 loan offers side-by-side in ₹ INR.",
  },
  {
    icon: ClipboardList,
    title: "Application & Document Tracker",
    description:
      "Track each loan application through status timelines with a structured document checklist and private storage.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Track or import your cash flow",
    description:
      "Record manual entries or import CSV/XLSX/PDF statements with automatic categorization and duplicate checks.",
  },
  {
    step: "02",
    title: "Confirm income & estimate eligibility",
    description:
      "Review data-backed suggestions, confirm your monthly obligations, and inspect your affordability ratio.",
  },
  {
    step: "03",
    title: "Compare offers & track applications",
    description:
      "Compare EMI scenarios, organize required documents privately, and monitor every status update in one place.",
  },
];

// DEMO-ONLY: Fictional sample preview values strictly for the landing page illustration
const SAMPLE_PREVIEW_TRANSACTIONS = [
  {
    label: "Salary Credit — Acme Tech Pvt Ltd",
    date: "01 Dec",
    type: "income" as const,
    amount: 95000,
    tag: "Bank Transfer",
  },
  {
    label: "Apartment Rent — Indiranagar",
    date: "03 Dec",
    type: "expense" as const,
    amount: 24000,
    tag: "UPI",
  },
  {
    label: "Auto Loan EMI — HDFC Bank",
    date: "05 Dec",
    type: "expense" as const,
    amount: 11250,
    tag: "EMI",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-4 md:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
              <Landmark className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight">LoanWise</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How it works
            </a>
            <a href="#security" className="hover:text-foreground transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4")}
            >
              Log in
            </Link>
            <Link
              href="/register"
              className={cn(buttonVariants({ variant: "default" }), "h-10 px-4 gap-1.5")}
            >
              Get started
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-border bg-gradient-to-b from-card to-background">
          <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8 py-14 md:py-20">
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 space-y-6">
                <Badge
                  variant="secondary"
                  className="bg-primary-soft text-primary border border-primary/20 px-3 py-1 text-xs font-medium"
                >
                  Built for Indian personal finance (₹ INR)
                </Badge>
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-foreground leading-[1.12]">
                  Understand your cash flow. Plan every loan with clarity.
                </h1>
                <p className="text-base sm:text-lg text-muted-foreground max-w-xl">
                  LoanWise brings together expense tracking, statement imports,
                  EMI comparisons, affordability estimates, and application
                  document tracking in one calm, transparent workspace.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/register"
                    className={cn(
                      buttonVariants({ variant: "default" }),
                      "h-12 px-6 text-base gap-2"
                    )}
                  >
                    Create free account
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/login"
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "h-12 px-6 text-base"
                    )}
                  >
                    Sign in
                  </Link>
                </div>
                <p className="text-xs text-muted-foreground">
                  No bank passwords, UPI PINs, or OTPs ever requested. Eligibility
                  outputs are estimates only.
                </p>
              </div>

              {/* Product Mock Preview built with real components (Sample) */}
              <div className="lg:col-span-6">
                <Card className="rounded-2xl border bg-card p-4 sm:p-5 shadow-md">
                  <CardHeader className="p-0 pb-4 flex flex-row items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <CardTitle className="text-base font-semibold">
                        Monthly Financial Snapshot
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        Sample dashboard view using fictional INR data
                      </p>
                    </div>
                    <DemoBadge />
                  </CardHeader>
                  <CardContent className="p-0 space-y-4">
                    {/* // DEMO-ONLY sample preview figures */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <StatCard
                        label="Monthly Income (Sample)"
                        value="₹95,000.00"
                        deltaPercent={4.2}
                        icon={Wallet}
                        iconTone="success"
                      />
                      <StatCard
                        label="Total Expenses (Sample)"
                        value="₹48,250.00"
                        deltaPercent={-3.1}
                        icon={BarChart3}
                        iconTone="danger"
                      />
                    </div>

                    <div className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Recent Ledger Entries (Sample)</span>
                        <span>INR (₹)</span>
                      </div>
                      <ul className="divide-y divide-border">
                        {SAMPLE_PREVIEW_TRANSACTIONS.map((item) => (
                          <li
                            key={item.label}
                            className="flex items-center justify-between gap-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-foreground truncate">
                                {item.label}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {item.date} • {item.tag}
                              </p>
                            </div>
                            <MoneyText
                              amount={item.amount}
                              variant={item.type}
                              className="shrink-0"
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section id="features" className="py-16 md:py-20">
          <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                Everything you need before and during a loan application
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                Designed around accurate rupee math, clear assumptions, and zero
                hidden heuristics.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card
                    key={feature.title}
                    className="h-full rounded-xl border bg-card p-5 shadow-sm transition-all duration-150 hover:shadow-md hover:border-primary/30"
                  >
                    <CardContent className="p-0 space-y-3">
                      <div className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-semibold text-foreground">
                        {feature.title}
                      </h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {feature.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section
          id="how-it-works"
          className="border-y border-border bg-card py-16 md:py-20"
        >
          <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
                How LoanWise works
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground">
                Three transparent steps from everyday transactions to confident
                loan planning.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-border bg-background p-6 space-y-3"
                >
                  <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 font-mono text-xs font-semibold text-primary">
                    Step {item.step}
                  </span>
                  <h3 className="text-lg font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust & Security */}
        <section id="security" className="py-16 md:py-20">
          <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8">
            <Card className="rounded-2xl border bg-[#0B1220] text-slate-100 p-6 sm:p-10 shadow-md">
              <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-300">
                    <ShieldCheck className="size-4" aria-hidden="true" />
                    Privacy &amp; Security First
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                    Your financial records stay under your control
                  </h2>
                  <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
                    LoanWise never asks for net-banking passwords, UPI PINs, or
                    OTPs. Import statements directly or explore our clearly
                    marked Account Aggregator demo flow.
                  </p>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  {[
                    "Strong bcrypt password hashing & HTTP-only JWT sessions",
                    "Private document storage with short-lived signed downloads",
                    "Consent-gated statement processing with 1-click JSON export",
                    "Full account and stored-file deletion anytime in Settings",
                  ].map((point) => (
                    <div key={point} className="flex items-start gap-2.5 text-sm">
                      <CheckCircle2
                        className="size-4 shrink-0 text-emerald-400 mt-0.5"
                        aria-hidden="true"
                      />
                      <span className="text-slate-200">{point}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </section>
      </main>

      {/* Footer with Disclaimer */}
      <footer className="border-t border-border bg-card py-8">
        <div className="mx-auto max-w-[1280px] px-4 md:px-6 lg:px-8 space-y-6">
          <DisclaimerBanner />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Lock className="size-3.5" aria-hidden="true" />
              <span>
                LoanWise Personal Finance &amp; Loan Eligibility Tracker (INR)
              </span>
            </div>
            <div className="flex items-center gap-4">
              <Link href="/login" className="hover:text-foreground">
                Log in
              </Link>
              <Link href="/register" className="hover:text-foreground">
                Create account
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

