"use client";

import { useSyncExternalStore } from "react";

export const dateRangeOptions = { daily: "Today", weekly: "Last 7 days", monthly: "This month" } as const;
type DateRange = keyof typeof dateRangeOptions;
const eventName = "loanwise:date-range-preference";

function subscribe(changed: () => void) {
  window.addEventListener("storage", changed);
  window.addEventListener(eventName, changed);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(eventName, changed);
  };
}

function valid(value: string | null): value is DateRange {
  return value !== null && Object.hasOwn(dateRangeOptions, value);
}

export function useDateRangePreference(userId: string) {
  const key = "loanwise.date-range." + userId;
  const value = useSyncExternalStore(subscribe, () => {
    try {
      const selected = window.localStorage.getItem(key);
      return valid(selected) ? selected : "monthly";
    } catch {
      return "monthly";
    }
  }, () => "monthly");
  return [value, (next: string) => {
    if (!valid(next)) return false;
    try {
      window.localStorage.setItem(key, next);
      window.dispatchEvent(new Event(eventName));
      return true;
    } catch {
      return false;
    }
  }] as const;
}
