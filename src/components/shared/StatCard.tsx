import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface StatCardProps {
  label: string;
  value: string | null;
  emptyText?: string;
  deltaPercent?: number | null;
  deltaLabel?: string;
  icon?: LucideIcon;
  iconTone?: "primary" | "success" | "danger" | "warning" | "info";
  infoTooltip?: string;
  loading?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<StatCardProps["iconTone"]>, string> = {
  primary: "bg-primary-soft text-primary",
  success: "bg-emerald-500/10 text-success",
  danger: "bg-rose-500/10 text-danger",
  warning: "bg-amber-500/10 text-warning",
  info: "bg-sky-500/10 text-info",
};

export function StatCard({
  label,
  value,
  emptyText = "—",
  deltaPercent,
  deltaLabel = "vs last period",
  icon: Icon,
  iconTone = "primary",
  infoTooltip,
  loading = false,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <Card className={cn("h-full rounded-xl border bg-card p-5 shadow-sm", className)}>
        <CardContent className="p-0 space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-10 rounded-full" />
          </div>
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-24" />
        </CardContent>
      </Card>
    );
  }

  const hasDelta = typeof deltaPercent === "number" && Number.isFinite(deltaPercent);
  const isPositive = (deltaPercent ?? 0) >= 0;

  return (
    <Card
      className={cn(
        "h-full rounded-xl border bg-card p-4 sm:p-5 shadow-sm transition-shadow duration-150",
        className
      )}
    >
      <CardContent className="p-0 flex flex-col justify-between h-full gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
            <span>{label}</span>
            {infoTooltip ? (
              <Tooltip>
                <TooltipTrigger
                  type="button"
                  aria-label={`Info about ${label}`}
                  className="inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Info className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent side="top">{infoTooltip}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
          {Icon ? (
            <div
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full",
                TONE_CLASSES[iconTone]
              )}
              aria-hidden="true"
            >
              <Icon className="size-5" />
            </div>
          ) : null}
        </div>

        <div className="text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-foreground">
          {value ?? (
            <span className="text-muted-foreground font-medium">{emptyText}</span>
          )}
        </div>

        <div className="min-h-5 flex items-center gap-2 text-xs">
          {hasDelta ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-medium tabular-nums",
                isPositive
                  ? "bg-emerald-500/10 text-success"
                  : "bg-rose-500/10 text-danger"
              )}
            >
              {isPositive ? (
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="size-3.5" aria-hidden="true" />
              )}
              {Math.abs(deltaPercent!).toFixed(1)}%
            </span>
          ) : null}
          {hasDelta ? (
            <span className="text-muted-foreground">{deltaLabel}</span>
          ) : (
            <span className="text-muted-foreground">No period data yet</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

