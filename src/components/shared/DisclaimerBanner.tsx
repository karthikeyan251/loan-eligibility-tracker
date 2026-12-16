import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function DisclaimerBanner({ className }: { className?: string }) {
  return (
    <Alert className={className}>
      <Info className="size-4 text-info" />
      <AlertTitle className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Eligibility Estimate Disclaimer
      </AlertTitle>
      <AlertDescription className="text-xs text-muted-foreground">
        This is an estimate based on the information you provided. Actual loan
        approval depends on each lender&apos;s policies, credit score/history, and
        document verification. LoanWise does not guarantee approval.
      </AlertDescription>
    </Alert>
  );
}

