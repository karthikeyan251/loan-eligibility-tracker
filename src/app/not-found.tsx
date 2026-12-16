import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-4 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary-soft text-primary">
        <FileQuestion className="size-7" aria-hidden="true" />
      </div>
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Error 404
      </p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
        Page not found
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        The page or resource you requested doesn&apos;t exist or you do not have
        access to it.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/dashboard"
          className={cn(buttonVariants({ variant: "default" }), "h-10 px-4")}
        >
          Go to Dashboard
        </Link>
        <Link
          href="/"
          className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}
        >
          Back home
        </Link>
      </div>
    </div>
  );
}

