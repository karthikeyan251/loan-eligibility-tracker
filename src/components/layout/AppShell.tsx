"use client";

import * as React from "react";
import { cn } from "cn";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import type { Role } from "@/generated/prisma/enums";

const SIDEBAR_STORAGE_KEY = "loanwise.sidebar.collapsed";
const SIDEBAR_EVENT = "loanwise:sidebar-toggle";

function subscribeSidebar(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

interface AppShellProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
  };
  children: React.ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const collapsed = React.useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);

  const handleToggleCollapse = () => {
    try {
      const next = !getSidebarSnapshot();
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      window.dispatchEvent(new Event(SIDEBAR_EVENT));
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-foreground focus:ring-2 focus:ring-primary"
      >
        Skip to main content
      </a>
      <Sidebar
        role={user.role}
        collapsed={collapsed}
        onToggleCollapse={handleToggleCollapse}
      />

      <MobileNav
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
        role={user.role}
      />

      <div
        className={cn(
          "flex-1 flex flex-col min-w-0 motion-safe:transition-[padding] motion-safe:duration-200 pb-20 md:pb-0",
          collapsed ? "md:pl-[72px]" : "md:pl-[72px] lg:pl-[264px]"
        )}
      >
        <Topbar user={user} onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main id="main-content" tabIndex={-1} className="flex-1 scroll-mt-16">
          <div className="mx-auto w-full max-w-[1280px] px-4 md:px-6 lg:px-8 py-6">
            {children}
          </div>
        </main>
      </div>

      <BottomTabBar onOpenMore={() => setMobileNavOpen(true)} />
    </div>
  );
}
