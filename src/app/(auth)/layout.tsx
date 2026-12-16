import Link from "next/link";
import { CheckCircle2, Landmark, ShieldCheck } from "lucide-react";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      {/* Left: Form */}
      <div className="flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
              <Landmark className="size-5" aria-hidden="true" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-foreground">
              LoanWise
            </span>
          </Link>
          <Link
            href="/"
            className="text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            Back to home
          </Link>
        </div>

        <div className="mx-auto w-full max-w-md py-8">{children}</div>

        <p className="text-center text-xs text-muted-foreground">
          LoanWise never asks for UPI PINs, bank passwords, or OTPs.
        </p>
      </div>

      {/* Right: Brand Panel (Desktop) */}
      <div className="hidden lg:flex flex-col justify-between bg-[#0B1220] p-12 text-slate-100">
        <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-indigo-300">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Transparent Personal Finance &amp; Loan Planning
        </div>

        <div className="space-y-6 max-w-lg">
          <h2 className="text-3xl font-semibold tracking-tight text-white leading-snug">
            Know your true EMI capacity before you apply.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Track monthly cash flow in ₹ INR, import bank and UPI statements
            safely, compare loan tenures, and organize your loan application
            documents in one secure workspace.
          </p>
          <ul className="space-y-3 text-sm text-slate-200">
            {[
              "Accurate Decimal-precision EMI & amortization schedules",
              "User-confirmed income & existing EMI affordability checks",
              "Private document storage with short-lived signed access",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="size-4 shrink-0 text-emerald-400 mt-0.5"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-400">
          Eligibility figures are estimates only and do not guarantee lender
          approval.
        </p>
      </div>
    </div>
  );
}

