"use client";

import { RotateCcw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  TRANSACTION_SOURCE_LABELS,
  TRANSACTION_TYPE_LABELS,
} from "@/config/categories";
import {
  Category,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";

export interface TransactionFilterState {
  preset: "" | "daily" | "weekly" | "monthly" | "custom";
  from: string;
  to: string;
  category: "" | Category;
  paymentMethod: "" | PaymentMethod;
  type: "" | TransactionType;
  source: "" | TransactionSource;
  search: string;
}

export const INITIAL_TRANSACTION_FILTERS: TransactionFilterState = {
  preset: "",
  from: "",
  to: "",
  category: "",
  paymentMethod: "",
  type: "",
  source: "",
  search: "",
};

const PRESET_LABELS: Record<string, string> = {
  "": "All dates",
  daily: "Today",
  weekly: "Last 7 days",
  monthly: "This month",
  custom: "Custom range",
};

interface TransactionFiltersProps {
  filters: TransactionFilterState;
  onChange: (next: TransactionFilterState) => void;
  onReset: () => void;
}

export function TransactionFilters({
  filters,
  onChange,
  onReset,
}: TransactionFiltersProps) {
  const hasActive =
    Boolean(filters.preset) ||
    Boolean(filters.from) ||
    Boolean(filters.to) ||
    Boolean(filters.category) ||
    Boolean(filters.paymentMethod) ||
    Boolean(filters.type) ||
    Boolean(filters.source) ||
    Boolean(filters.search);

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {/* Search */}
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search description..."
            aria-label="Search transactions by description"
            className="h-10 rounded-lg pl-9"
          />
        </div>

        {/* Date Preset */}
        <Select
          value={filters.preset || "__ALL__"}
          onValueChange={(val) => {
            const nextPreset = val === "__ALL__" ? "" : (val as TransactionFilterState["preset"]);
            onChange({
              ...filters,
              preset: nextPreset,
              ...(nextPreset !== "custom" ? { from: "", to: "" } : {}),
            });
          }}
        >
          <SelectTrigger aria-label="Date range preset" className="h-10 w-full rounded-lg">
            <SelectValue>
              {PRESET_LABELS[filters.preset] ?? "All dates"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__ALL__">All dates</SelectItem>
            <SelectItem value="daily">Today</SelectItem>
            <SelectItem value="weekly">Last 7 days</SelectItem>
            <SelectItem value="monthly">This month</SelectItem>
            <SelectItem value="custom">Custom range</SelectItem>
          </SelectContent>
        </Select>

        {/* Type */}
        <Select
          value={filters.type || "__ALL__"}
          onValueChange={(val) =>
            onChange({
              ...filters,
              type: val === "__ALL__" ? "" : (val as TransactionType),
            })
          }
        >
          <SelectTrigger aria-label="Filter by type" className="h-10 w-full rounded-lg">
            <SelectValue>
              {filters.type ? TRANSACTION_TYPE_LABELS[filters.type] : "All types"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__ALL__">All types</SelectItem>
            {Object.values(TransactionType).map((t) => (
              <SelectItem key={t} value={t}>
                {TRANSACTION_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Category */}
        <Select
          value={filters.category || "__ALL__"}
          onValueChange={(val) =>
            onChange({
              ...filters,
              category: val === "__ALL__" ? "" : (val as Category),
            })
          }
        >
          <SelectTrigger aria-label="Filter by category" className="h-10 w-full rounded-lg">
            <SelectValue>
              {filters.category
                ? CATEGORY_LABELS[filters.category]
                : "All categories"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__ALL__">All categories</SelectItem>
            {Object.values(Category).map((cat) => (
              <SelectItem key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Payment Method */}
        <Select
          value={filters.paymentMethod || "__ALL__"}
          onValueChange={(val) =>
            onChange({
              ...filters,
              paymentMethod: val === "__ALL__" ? "" : (val as PaymentMethod),
            })
          }
        >
          <SelectTrigger aria-label="Filter by payment method" className="h-10 w-full rounded-lg">
            <SelectValue>
              {filters.paymentMethod
                ? PAYMENT_METHOD_LABELS[filters.paymentMethod]
                : "All methods"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__ALL__">All methods</SelectItem>
            {Object.values(PaymentMethod).map((pm) => (
              <SelectItem key={pm} value={pm}>
                {PAYMENT_METHOD_LABELS[pm]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {filters.preset === "custom" ? (
            <>
              <Input
                type="date"
                value={filters.from}
                onChange={(e) => onChange({ ...filters, from: e.target.value })}
                aria-label="From date"
                className="h-9 w-40 rounded-lg text-xs"
              />
              <span className="text-xs text-muted-foreground">to</span>
              <Input
                type="date"
                value={filters.to}
                onChange={(e) => onChange({ ...filters, to: e.target.value })}
                aria-label="To date"
                className="h-9 w-40 rounded-lg text-xs"
              />
            </>
          ) : null}

          <Select
            value={filters.source || "__ALL__"}
            onValueChange={(val) =>
              onChange({
                ...filters,
                source: val === "__ALL__" ? "" : (val as TransactionSource),
              })
            }
          >
            <SelectTrigger aria-label="Filter by source" className="h-9 w-36 rounded-lg text-xs">
              <SelectValue>
                {filters.source
                  ? TRANSACTION_SOURCE_LABELS[filters.source]
                  : "All sources"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__ALL__">All sources</SelectItem>
              {Object.values(TransactionSource).map((src) => (
                <SelectItem key={src} value={src}>
                  {TRANSACTION_SOURCE_LABELS[src]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {hasActive ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            className="h-9 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}
