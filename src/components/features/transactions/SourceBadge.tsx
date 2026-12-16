import { Badge } from "@/components/ui/badge";
import { DemoBadge } from "@/components/shared/DemoBadge";
import { TransactionSource } from "@/generated/prisma/enums";
import { cn } from "cn";

export function SourceBadge({
  source,
  className,
}: {
  source: TransactionSource;
  className?: string;
}) {
  if (source === TransactionSource.AGGREGATOR_DEMO) {
    // DEMO-ONLY source indicator
    return <DemoBadge className={className} />;
  }

  if (source === TransactionSource.IMPORT) {
    return (
      <Badge
        variant="secondary"
        className={cn(
          "bg-sky-500/10 text-info border border-sky-500/20 text-[11px] font-medium",
          className
        )}
      >
        Imported
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn("text-[11px] font-medium text-muted-foreground", className)}
    >
      Manual
    </Badge>
  );
}
