"use client";

import { type FormEvent } from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { dateRangeOptions, useDateRangePreference } from "@/hooks/useDateRangePreference";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { appRequest } from "@/components/features/applications/client";
import { inputClass } from "@/components/features/applications/ApplicationsView";
import type { ProfileDto } from "@/app/api/profile/route";

export function AccountSettings({ userId }: { userId: string }) {
  const client = useQueryClient();
  const [range, setRange] = useDateRangePreference(userId);
  const profile = useQuery({ queryKey: ["profile", userId], queryFn: () => appRequest<ProfileDto>("profile") });
  const consent = useMutation({
    mutationFn: (accepted: boolean) => appRequest("profile/consent", "POST", { consentFinancialProcessing: accepted }),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ["profile"] }); toast.success("Financial data consent updated"); },
    onError: error => toast.error(error.message),
  });
  const password = useMutation({
    mutationFn: (data: object) => appRequest("account/password", "PATCH", data),
    onSuccess: async () => { client.clear(); await signOut({ redirectTo: "/login" }); },
  });
  const remove = useMutation({
    mutationFn: (data: object) => appRequest("account", "DELETE", data),
    onSuccess: async () => { client.clear(); await signOut({ redirectTo: "/" }); },
  });
  const download = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/account/export", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Unable to export your data.");
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "loanwise-account.json";
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: error => toast.error(error.message),
  });
  function formData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget));
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-4 text-sm">
      <Link href="/profile" className="text-primary underline">Edit profile</Link>
      <Link href="/notifications" className="text-primary underline">Notifications</Link>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card><CardHeader><CardTitle>Change password</CardTitle></CardHeader>
        <CardContent><form className="grid gap-3" onSubmit={event => password.mutate(formData(event))}>
          <label className="grid gap-1 text-sm">Current password<input type="password" name="password" autoComplete="current-password" className={inputClass} required /></label>
          <label className="grid gap-1 text-sm">New password<input type="password" name="newPassword" autoComplete="new-password" minLength={8} maxLength={72} className={inputClass} required /></label>
          <label className="grid gap-1 text-sm">Confirm new password<input type="password" name="confirmPassword" autoComplete="new-password" className={inputClass} required /></label>
          <Button type="submit" disabled={password.isPending}>Update password</Button>
          {password.error && <p role="alert" className="text-sm text-danger">{password.error.message}</p>}
        </form></CardContent>
      </Card>
      <Card><CardHeader><CardTitle>Privacy and preferences</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {profile.isPending && <p role="status" className="text-sm">Loading consent settings…</p>}
          {profile.isError && <p role="alert" className="text-sm">{profile.error.message} <Button onClick={() => void profile.refetch()} size="sm">Retry</Button></p>}
          {profile.data && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={profile.data.consentFinancialProcessing} disabled={consent.isPending}
              onChange={event => consent.mutate(event.target.checked)} />
            Allow processing of uploaded financial data
          </label>}
          <div className="flex items-center gap-2 text-sm"><span>Appearance</span><ThemeToggle /></div>
          <label className="grid gap-1 text-sm">Default analytics date range
            <select className={inputClass} value={range} onChange={event => {
              if (setRange(event.target.value)) toast.success("Date range saved on this device");
              else toast.error("Unable to save the date range on this device");
            }}>{Object.entries(dateRangeOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          </label>
          <Button type="button" variant="outline" disabled={download.isPending} onClick={() => download.mutate()}>Export my data</Button>
        </CardContent>
      </Card>
    </div>
    <Card><CardHeader><CardTitle>Delete account</CardTitle></CardHeader><CardContent className="space-y-3">
      <p className="text-sm text-muted-foreground">This permanently deletes your account, saved calculations, applications, and uploaded files.</p>
      <form className="grid max-w-md gap-3" onSubmit={event => remove.mutate(formData(event))}>
        <label className="grid gap-1 text-sm">Password to delete account<input type="password" name="password" autoComplete="current-password" className={inputClass} required /></label>
        <label className="grid gap-1 text-sm">Type DELETE to confirm<input name="confirmation" type="text" pattern="DELETE" autoComplete="off" className={inputClass} required /></label>
        <Button type="submit" variant="destructive" disabled={remove.isPending}>{remove.isPending ? "Deleting…" : "Delete my account"}</Button>
        {remove.error && <p role="alert" className="text-sm text-danger">{remove.error.message}</p>}
      </form>
    </CardContent></Card>
  </div>;
}
