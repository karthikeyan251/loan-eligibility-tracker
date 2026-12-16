"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled route error:", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-amber-500/10 text-warning">
        <AlertTriangle className="size-7" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        Something went wrong
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        An unexpected error occurred while loading this page. Try again or return
        to your dashboard.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Button type="button" onClick={reset} className="h-10 gap-2 px-4">
          <RotateCcw className="size-4" />
          Try again
        </Button>
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}

