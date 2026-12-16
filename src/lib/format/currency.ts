const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatInr(
  value: number | string,
  options?: { decimals?: boolean }
): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) {
    return "₹0.00";
  }
  return options?.decimals === false
    ? inrWholeFormatter.format(num)
    : inrFormatter.format(num);
}

function formatTrimmed(num: number, decimals: number): string {
  return num.toFixed(decimals).replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

export function formatCompactInr(value: number | string): string {
  const num = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(num)) {
    return "₹0";
  }
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}₹${formatTrimmed(abs / 1_00_00_000, 2)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${formatTrimmed(abs / 1_00_000, 2)}L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${formatTrimmed(abs / 1_000, 1)}K`;
  }
  return `${sign}${inrWholeFormatter.format(abs)}`;
}

