import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Access forbidden" };

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-rose-500/10 text-danger">
        <ShieldAlert className="size-7" aria-hidden="true" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Error 403
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
        Access forbidden
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        You don&apos;t have permission to view this area. Admin privileges are
        required for reviewer tools.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: "default" }), "h-10 px-4")}
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}

