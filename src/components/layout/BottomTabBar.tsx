"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  ClipboardList,
  LayoutDashboard,
  MoreHorizontal,
  Plus,
} from "lucide-react";
import { cn } from "cn";

interface BottomTabBarProps {
  onOpenMore: () => void;
}

export function BottomTabBar({ onOpenMore }: BottomTabBarProps) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
    >
      <div className="grid grid-cols-5 items-center h-16 px-1">
        <Link
          href="/dashboard"
          aria-current={isActive("/dashboard") ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
            isActive("/dashboard") ? "text-primary" : "text-muted-foreground"
          )}
        >
          <LayoutDashboard className="size-5" aria-hidden="true" />
          <span>Dashboard</span>
        </Link>

        <Link
          href="/transactions"
          aria-current={isActive("/transactions") ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
            isActive("/transactions") ? "text-primary" : "text-muted-foreground"
          )}
        >
          <ArrowLeftRight className="size-5" aria-hidden="true" />
          <span>Txns</span>
        </Link>

        <div className="flex items-center justify-center">
          <Link
            href="/transactions?add=1"
            aria-label="Add transaction"
            className="flex size-12 -mt-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background transition-transform active:scale-95"
          >
            <Plus className="size-6" aria-hidden="true" />
          </Link>
        </div>

        <Link
          href="/applications"
          aria-current={isActive("/applications") ? "page" : undefined}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium",
            isActive("/applications") || isActive("/eligibility")
              ? "text-primary"
              : "text-muted-foreground"
          )}
        >
          <ClipboardList className="size-5" aria-hidden="true" />
          <span>Loans</span>
        </Link>

        <button
          type="button"
          onClick={onOpenMore}
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
        >
          <MoreHorizontal className="size-5" aria-hidden="true" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}

