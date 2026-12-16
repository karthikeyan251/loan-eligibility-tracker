"use client";

import Link from "next/link";
import { Menu, Plus } from "lucide-react";
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { UserMenu } from "@/components/layout/UserMenu";
import type { Role } from "@/generated/prisma/enums";

interface TopbarProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  onOpenMobileNav: () => void;
}

export function Topbar({ user, onOpenMobileNav }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card/95 backdrop-blur px-4 md:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="inline-flex size-10 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-muted md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <Menu className="size-5" />
        </button>
        <div className="min-w-0 truncate">
          <Breadcrumbs />
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Link
          href="/transactions?add=1"
          className={cn(
            buttonVariants({ variant: "default" }),
            "hidden sm:inline-flex h-10 gap-1.5 rounded-lg px-3.5 text-sm font-medium"
          )}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Add transaction</span>
        </Link>

        <NotificationBell userId={user.id} />
        <ThemeToggle />
        <UserMenu user={user} />
      </div>
    </header>
  );
}

