"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Info,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/layout/PageHeader";
import { DemoBadge } from "@/components/shared/DemoBadge";
import type {
  AggregatorConsentArtifact,
  AggregatorProviderInfo,
} from "@/lib/aggregator/types";

// DEMO-ONLY: Simulated RBI Account Aggregator UI routed through the real import pipeline.
export function BankConnectView() {
  const queryClient = useQueryClient();
  const [selectedProvider, setSelectedProvider] =
    React.useState<AggregatorProviderInfo | null>(null);
  const [consent, setConsent] =
    React.useState<AggregatorConsentArtifact | null>(null);
  const [syncResult, setSyncResult] = React.useState<{
    importId: string;
    totalRows: number;
    importedRows: number;
    skippedDuplicates: number;
    skippedTransfers: number;
  } | null>(null);

  const { data: providers, isLoading } = useQuery({
    queryKey: ["aggregator-providers"],
    queryFn: async (): Promise<AggregatorProviderInfo[]> => {
      const res = await fetch("/api/aggregator/providers", {
        cache: "no-store",
      });
      const payload = (await res.json()) as {
        data: { providers: AggregatorProviderInfo[] };
      };
      return payload.data?.providers ?? [];
    },
  });

  const consentMutation = useMutation({
    mutationFn: async (providerId: string) => {
      const res = await fetch("/api/aggregator/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      const payload = (await res.json()) as {
        data: AggregatorConsentArtifact;
      };
      if (!res.ok) throw new Error("Unable to create demo consent.");
      return payload.data;
    },
    onSuccess: (artifact) => {
      setConsent(artifact);
      toast.success("Demo AA consent approved");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const syncMutation = useMutation({
    mutationFn: async () => {
      if (!selectedProvider || !consent) {
        throw new Error("Consent artifact is missing.");
      }
      const res = await fetch("/api/aggregator/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          providerId: selectedProvider.id,
          consentId: consent.consentId,
        }),
      });
      const payload = (await res.json()) as {
        data: {
          importId: string;
          totalRows: number;
          importedRows: number;
          skippedDuplicates: number;
          skippedTransfers: number;
        };
      };
      if (!res.ok) throw new Error("Demo sync failed.");
      return payload.data;
    },
    onSuccess: (res) => {
      setSyncResult(res);
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      void queryClient.invalidateQueries({ queryKey: ["imports-history"] });
      toast.success(`Synced ${res.importedRows} fictional demo transaction(s)`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bank Connect"
        badge={<DemoBadge />}
        description="Simulated RBI Account Aggregator consent & transaction sync flow."
      />

      <Alert>
        <Info className="size-4 text-info" />
        <AlertTitle className="flex items-center gap-2 text-sm font-semibold">
          Demo Environment Notice
          <DemoBadge />
        </AlertTitle>
        <AlertDescription className="text-xs text-muted-foreground">
          This Account Aggregator flow uses fictional institutions and mock data.
          Real bank connectivity requires an RBI-licensed Account Aggregator (AA)
          and FIU registration. No banking credentials, OTPs, or UPI PINs are ever
          collected. Synced mock rows pass through the real LoanWise normalization
          and deduplication pipeline with source labelled <strong>Demo</strong>.
        </AlertDescription>
      </Alert>

      {/* Step 1: Institution Picker */}
      {!consent && !syncResult ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
            <CardHeader className="p-0">
              <CardTitle className="text-base font-semibold">
                1. Choose a mock Financial Information Provider (FIP)
              </CardTitle>
              <CardDescription>
                Select a fictional bank to preview the RBI AA consent screen.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 space-y-2.5">
              {isLoading ? (
                <p className="text-xs text-muted-foreground">
                  Loading demo institutions...
                </p>
              ) : (
                (providers ?? []).map((provider) => {
                  const selected = selectedProvider?.id === provider.id;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => setSelectedProvider(provider)}
                      className={cn(
                        "w-full flex items-center justify-between rounded-lg border p-3.5 text-left transition-colors",
                        selected
                          ? "border-primary bg-primary-soft/50"
                          : "border-border hover:bg-muted/40"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-primary">
                          <Building2 className="size-4" />
                        </div>
                        <div>
                          <p className="text-sm font-medium">{provider.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {provider.accountType} • {provider.maskedAccountHint}
                          </p>
                        </div>
                      </div>
                      <DemoBadge />
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
            <CardHeader className="p-0">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <ShieldCheck className="size-5 text-primary" />
                2. RBI Account Aggregator Consent Preview
              </CardTitle>
              <CardDescription>
                Review data scope, duration, and purpose before approving mock sync.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 space-y-4">
              {selectedProvider ? (
                <div className="rounded-lg border bg-muted/30 p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Institution</span>
                    <span className="font-medium">{selectedProvider.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Data scope</span>
                    <span className="font-medium">
                      Profile, Summary &amp; Transactions
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Fetch range</span>
                    <span className="font-medium">Last 3 months (Read-only)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Purpose</span>
                    <span className="font-medium text-right max-w-[220px]">
                      Cash-flow analytics &amp; loan affordability estimate
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Select an institution on the left to inspect its consent artifact.
                </p>
              )}

              <Button
                type="button"
                disabled={!selectedProvider || consentMutation.isPending}
                onClick={() => {
                  if (selectedProvider) {
                    consentMutation.mutate(selectedProvider.id);
                  }
                }}
                className="h-10 w-full gap-2"
              >
                {consentMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Creating demo consent...
                  </>
                ) : (
                  <>
                    Approve demo consent
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Step 2: Approved -> Trigger Sync */}
      {consent && !syncResult ? (
        <Card className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="default" className="bg-success text-white">
                Consent Approved (Demo)
              </Badge>
              <span className="font-mono text-xs text-muted-foreground">
                {consent.consentId}
              </span>
            </div>
            <DemoBadge />
          </div>
          <p className="text-sm text-muted-foreground">
            Click below to fetch fictional transactions from{" "}
            <strong>{selectedProvider?.name}</strong> and route them through
            LoanWise&apos;s categorization, transfer-detection, and duplicate-check
            pipeline.
          </p>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConsent(null)}
            >
              Change bank
            </Button>
            <Button
              type="button"
              disabled={syncMutation.isPending}
              onClick={() => syncMutation.mutate()}
              className="h-10 gap-2"
            >
              {syncMutation.isPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Syncing mock transactions...
                </>
              ) : (
                "Sync demo transactions"
              )}
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Step 3: Results */}
      {syncResult ? (
        <Card className="rounded-xl border bg-card p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-emerald-500/10 text-success">
            <CheckCircle2 className="size-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-semibold">Demo sync completed</h2>
            <p className="text-sm text-muted-foreground">
              Imported {syncResult.importedRows} fictional transaction(s); skipped{" "}
              {syncResult.skippedDuplicates} duplicate(s) and flagged{" "}
              {syncResult.skippedTransfers} own-account transfer(s).
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/transactions"
              className={cn(buttonVariants({ variant: "default" }), "h-10 px-5")}
            >
              View synced transactions
            </Link>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSyncResult(null);
                setConsent(null);
                setSelectedProvider(null);
              }}
            >
              Run another demo sync
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
