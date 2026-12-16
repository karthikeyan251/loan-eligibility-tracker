import { cn } from "cn";
import { formatInr } from "@/lib/format/currency";

interface MoneyTextProps {
  amount: number | string;
  variant?: "income" | "expense" | "neutral";
  decimals?: boolean;
  className?: string;
}

export function MoneyText({
  amount,
  variant = "neutral",
  decimals = true,
  className,
}: MoneyTextProps) {
  const formatted = formatInr(amount, { decimals });
  const prefix =
    variant === "income" ? "+" : variant === "expense" ? "-" : "";

  return (
    <span
      className={cn(
        "tabular-nums font-medium",
        variant === "income" && "text-success",
        variant === "expense" && "text-danger",
        variant === "neutral" && "text-foreground",
        className
      )}
    >
      {prefix}
      {formatted}
    </span>
  );
}

