"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { appRequest, notificationKey } from "@/components/features/applications/client";
import type { NotificationItem, Page } from "@/lib/applications/dto";

export function NotificationBell({ userId }: { userId: string }) {
  const query = useQuery({
    queryKey: [...notificationKey(userId), 1],
    queryFn: () => appRequest<Page<NotificationItem> & { unread: number }>("notifications"),
  });
  const unread = query.data?.unread ?? 0;
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="relative h-10 w-10"
      aria-label={`Notifications (${unread} unread)`}>
      <Bell className="size-4" />
      {unread > 0 && <span className="absolute right-1 top-1 rounded-full bg-danger px-1 text-[10px] text-white">{unread > 9 ? "9+" : unread}</span>}
    </Button>} />
    <DropdownMenuContent align="end" className="w-72 p-2">
      <DropdownMenuGroup><DropdownMenuLabel className="flex items-center justify-between gap-2">
        Notifications <Link href="/notifications" className="text-xs text-primary underline">View all</Link>
      </DropdownMenuLabel></DropdownMenuGroup>
      <DropdownMenuSeparator />
      {query.isPending ? <p className="p-3 text-xs">Loading notifications…</p>
        : query.isError ? <p className="p-3 text-xs">Notifications could not be loaded.</p>
        : query.data?.items.slice(0, 4).map(row => <div className="border-b p-2 text-xs" key={row.id}>
          <strong>{row.title}{!row.readAt && " · Unread"}</strong><p className="text-muted-foreground">{row.message}</p>
        </div>)}
      {query.isSuccess && !query.data.items.length && <p className="p-3 text-xs text-muted-foreground">You’re all caught up.</p>}
    </DropdownMenuContent>
  </DropdownMenu>;
}
