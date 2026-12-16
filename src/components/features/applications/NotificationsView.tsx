"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageSkeleton } from "@/components/shared/PageSkeleton";
import type { NotificationItem, Page } from "@/lib/applications/dto";
import { PageControls } from "./ApplicationsView";
import { appRequest, notificationKey, safeLink } from "./client";

export function NotificationsView({ userId }: { userId: string }) {
  const [page, setPage] = useState(1);
  const router = useRouter();
  const client = useQueryClient();
  const key = notificationKey(userId);
  const list = useQuery({
    queryKey: [...key, page],
    queryFn: () => appRequest<Page<NotificationItem> & { unread: number }>("notifications?page=" + page),
  });
  const read = useMutation({
    mutationFn: (id: string | null) => id ? appRequest("notifications/" + id + "/read", "PATCH")
      : appRequest("notifications/read-all", "POST"),
    onSuccess: () => { void client.invalidateQueries({ queryKey: key }); router.refresh(); },
    onError: error => toast.error(error.message),
  });
  if (list.isPending) return <PageSkeleton />;
  if (list.isError) return <p role="alert" className="text-danger">{list.error.message} <Button type="button" variant="outline" onClick={() => void list.refetch()}>Retry</Button></p>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p aria-live="polite">{list.data.unread} unread</p>
      <Button type="button" variant="outline" disabled={!list.data.unread || read.isPending} onClick={() => read.mutate(null)}>Mark all as read</Button>
    </div>
    {list.data.items.length ? list.data.items.map(item => {
      const link = safeLink(item.link);
      return <Card key={item.id}><CardContent className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-sm">
          <h2 className="font-semibold">{item.title}{!item.readAt && " · Unread"}</h2>
          <p>{item.message}</p><p className="text-muted-foreground">{new Date(item.createdAt).toLocaleString("en-IN")}</p>
          {link && <Link href={link} className="text-primary underline">Open details</Link>}
        </div>
        {!item.readAt && <Button type="button" size="sm" variant="outline" disabled={read.isPending} onClick={() => read.mutate(item.id)}>Mark as read</Button>}
      </CardContent></Card>;
    }) : <p className="rounded-lg border p-4">No notifications yet.</p>}
    <PageControls {...list.data} onPage={setPage} />
  </div>;
}
