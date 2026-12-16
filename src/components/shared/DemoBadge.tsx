import { Badge } from "@/components/ui/badge";
import { cn } from "cn";

// DEMO-ONLY visual indicator
export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5",
        className
      )}
    >
      Demo
    </Badge>
  );
}

