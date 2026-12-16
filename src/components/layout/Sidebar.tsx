"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, Landmark } from "lucide-react";
import { cn } from "cn";
import { NAV_GROUPS } from "@/config/nav";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Role } from "@/generated/prisma/enums";

interface SidebarProps {
  role: Role;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  role,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
  const pathname = usePathname();

  const visibleGroups = NAV_GROUPS.filter(
    (group) => !group.adminOnly || role === "ADMIN"
  );

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 z-30 border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200",
        collapsed ? "md:w-[72px]" : "md:w-[72px] lg:w-[264px]"
      )}
    >
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
        <Link
          href="/dashboard"
          aria-label="LoanWise dashboard"
          className="flex items-center gap-2.5 overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white shadow-sm">
            <Landmark className="size-5" aria-hidden="true" />
          </span>
          <span
            className={cn(
              "text-base font-semibold tracking-tight text-white transition-opacity",
              collapsed ? "hidden" : "hidden lg:inline-block"
            )}
          >
            LoanWise
          </span>
        </Link>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden lg:inline-flex size-8 items-center justify-center rounded-md text-sidebar-foreground/80 hover:bg-white/10 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          {collapsed ? (
            <ChevronRight className="size-4" />
          ) : (
            <ChevronLeft className="size-4" />
          )}
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {visibleGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p
              className={cn(
                "px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400",
                collapsed ? "sr-only" : "sr-only lg:not-sr-only"
              )}
            >
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items
                .filter((item) => !item.adminOnly || role === "ADMIN")
                .map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" &&
                      item.href !== "/import" &&
                      pathname.startsWith(`${item.href}/`));
                  const Icon = item.icon;

                  const linkNode = (
                    <Link
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
                        isActive
                          ? "bg-[rgba(79,70,229,0.18)] text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-[#4F46E5]"
                          : "text-[#CBD5E1] hover:bg-white/5 hover:text-white",
                        collapsed && "justify-center px-0"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-[18px] shrink-0",
                          isActive
                            ? "text-indigo-400"
                            : "text-slate-400 group-hover:text-slate-200"
                        )}
                        aria-hidden="true"
                      />
                      <span
                        className={cn(
                          "truncate flex-1",
                          collapsed ? "hidden" : "hidden lg:inline"
                        )}
                      >
                        {item.label}
                      </span>
                      {item.badge && !collapsed ? (
                        <span className="hidden lg:inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                          {item.badge}
                        </span>
                      ) : null}
                    </Link>
                  );

                  return (
                    <li key={item.href}>
                      {collapsed ? (
                        <Tooltip>
                          <TooltipTrigger render={linkNode} />
                          <TooltipContent side="right">
                            {item.label}
                            {item.badge ? ` (${item.badge})` : ""}
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        linkNode
                      )}
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer note */}
      <div
        className={cn(
          "border-t border-sidebar-border px-4 py-3 text-[11px] text-slate-400",
          collapsed ? "hidden" : "hidden lg:block"
        )}
      >
        INR (₹) • Personal Finance &amp; Loan Tracker
      </div>
    </aside>
  );
}

