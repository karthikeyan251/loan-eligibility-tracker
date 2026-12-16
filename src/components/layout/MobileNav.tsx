"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Landmark } from "lucide-react";
import { cn } from "cn";
import { NAV_GROUPS } from "@/config/nav";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Role } from "@/generated/prisma/enums";

interface MobileNavProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: Role;
}

export function MobileNav({ open, onOpenChange, role }: MobileNavProps) {
  const pathname = usePathname();
  const visibleGroups = NAV_GROUPS.filter(
    (group) => !group.adminOnly || role === "ADMIN"
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-[280px] max-w-[calc(100vw-2rem)] border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
      >
        <SheetHeader className="h-16 flex-row items-center gap-2.5 border-b border-sidebar-border px-4 py-0">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-white">
            <Landmark className="size-5" aria-hidden="true" />
          </span>
          <SheetTitle className="text-base font-semibold text-white">
            LoanWise
          </SheetTitle>
        </SheetHeader>

        <nav
          aria-label="Mobile navigation"
          className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        >
          {visibleGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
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
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => onOpenChange(false)}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "relative flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                            isActive
                              ? "bg-[rgba(79,70,229,0.18)] text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-[#4F46E5]"
                              : "text-[#CBD5E1] hover:bg-white/5 hover:text-white"
                          )}
                        >
                          <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.badge ? (
                            <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                              {item.badge}
                            </span>
                          ) : null}
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </nav>
      </SheetContent>
    </Sheet>
  );
}

