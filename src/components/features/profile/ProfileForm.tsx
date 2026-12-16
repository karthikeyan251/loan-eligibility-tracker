"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatInr } from "@/lib/format/currency";
import {
  profileUpdateSchema,
  type ProfileUpdateInput,
} from "@/lib/validators/profile";
import type { ProfileDto } from "@/app/api/profile/route";

const EMPLOYMENT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "SALARIED", label: "Salaried" },
  { value: "SELF_EMPLOYED", label: "Self-Employed" },
  { value: "BUSINESS", label: "Business Owner" },
  { value: "FREELANCER", label: "Freelancer" },
  { value: "STUDENT", label: "Student" },
  { value: "RETIRED", label: "Retired" },
  { value: "OTHER", label: "Other" },
];

const EMPLOYMENT_LABEL_MAP = Object.fromEntries(
  EMPLOYMENT_OPTIONS.map((o) => [o.value, o.label])
);

async function fetchProfile(): Promise<ProfileDto> {
  const res = await fetch("/api/profile", { cache: "no-store" });
  const payload = (await res.json()) as
    | { data: ProfileDto }
    | { error: { message: string } };
  if (!res.ok || "error" in payload) {
    throw new Error(
      "error" in payload ? payload.error.message : "Failed to load profile"
    );
  }
  return payload.data;
}

export function ProfileForm() {
  const queryClient = useQueryClient();

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      name: "",
      phone: "",
      dateOfBirth: "",
      city: "",
      employmentType: "",
      employerName: "",
      monthlyIncome: "",
      existingMonthlyEmi: "0",
      otherMonthlyObligations: "0",
    },
  });

  React.useEffect(() => {
    if (profile) {
      reset({
        name: profile.name,
        phone: profile.phone ?? "",
        dateOfBirth: profile.dateOfBirth ?? "",
        city: profile.city ?? "",
        employmentType: (profile.employmentType as ProfileUpdateInput["employmentType"]) ?? "",
        employerName: profile.employerName ?? "",
        monthlyIncome: profile.monthlyIncome ?? "",
        existingMonthlyEmi: profile.existingMonthlyEmi ?? "0.00",
        otherMonthlyObligations: profile.otherMonthlyObligations ?? "0.00",
      });
    }
  }, [profile, reset]);

  const watchedEmi = useWatch({ control, name: "existingMonthlyEmi" });
  const watchedOther = useWatch({ control, name: "otherMonthlyObligations" });
  const totalObligations =
    (Number(String(watchedEmi ?? "0").replace(/,/g, "")) || 0) +
    (Number(String(watchedOther ?? "0").replace(/,/g, "")) || 0);

  const saveMutation = useMutation({
    mutationFn: async (values: ProfileUpdateInput) => {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const payload = (await res.json()) as
        | { data: ProfileDto }
        | {
            error: {
              message: string;
              fieldErrors?: Record<string, string[]>;
            };
          };
      if (!res.ok || "error" in payload) {
        const err = "error" in payload ? payload.error : undefined;
        if (err?.fieldErrors) {
          for (const [field, messages] of Object.entries(err.fieldErrors)) {
            if (messages[0]) {
              setError(field as keyof ProfileUpdateInput, {
                message: messages[0],
              });
            }
          }
        }
        throw new Error(err?.message ?? "Unable to save profile.");
      }
      return payload.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(["profile"], updated);
      toast.success("Profile saved successfully");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const consentMutation = useMutation({
    mutationFn: async (nextConsent: boolean) => {
      const res = await fetch("/api/profile/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consentFinancialProcessing: nextConsent }),
      });
      const payload = (await res.json()) as
        | {
            data: {
              consentFinancialProcessing: boolean;
              consentAcceptedAt: string | null;
            };
          }
        | { error: { message: string } };
      if (!res.ok || "error" in payload) {
        throw new Error(
          "error" in payload ? payload.error.message : "Unable to update consent."
        );
      }
      return payload.data;
    },
    onSuccess: (consentData) => {
      queryClient.setQueryData<ProfileDto | undefined>(["profile"], (old) =>
        old
          ? {
              ...old,
              consentFinancialProcessing: consentData.consentFinancialProcessing,
              consentAcceptedAt: consentData.consentAcceptedAt,
            }
          : old
      );
      toast.success(
        consentData.consentFinancialProcessing
          ? "Financial processing consent granted"
          : "Financial processing consent withdrawn"
      );
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card className="rounded-xl border bg-card p-5 shadow-sm">
          <CardHeader className="p-0 pb-4">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-64" />
          </CardHeader>
          <CardContent className="p-0 grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="rounded-xl border bg-card p-5 shadow-sm">
          <CardHeader className="p-0 pb-4">
            <Skeleton className="h-5 w-48" />
          </CardHeader>
          <CardContent className="p-0 grid gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-10 w-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="size-4" />
        <AlertTitle>Unable to load your profile</AlertTitle>
        <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {error instanceof Error
              ? error.message
              : "Check your database connection and try again."}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit((vals) => saveMutation.mutate(vals))}
        className="space-y-6"
        noValidate
      >
        {/* Personal Information */}
        <Card className="rounded-xl border bg-card p-5 shadow-sm">
          <CardHeader className="p-0 pb-5">
            <CardTitle className="text-lg font-semibold">
              Personal Details
            </CardTitle>
            <CardDescription>
              Basic identity and contact information used on your loan profile.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">
                Full name <span className="text-danger">*</span>
              </Label>
              <Input
                id="name"
                type="text"
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.name)}
                {...register("name")}
              />
              {errors.name ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.name.message}</span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={profile.email}
                disabled
                className="h-10 rounded-lg bg-muted/60"
              />
              <p className="text-xs text-muted-foreground">
                Signed in as {profile.role}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Mobile number (India)</Label>
              <Input
                id="phone"
                type="tel"
                placeholder="9876543210"
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.phone)}
                {...register("phone")}
              />
              {errors.phone ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.phone.message}</span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dateOfBirth">Date of birth</Label>
              <Input
                id="dateOfBirth"
                type="date"
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.dateOfBirth)}
                {...register("dateOfBirth")}
              />
              {errors.dateOfBirth ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.dateOfBirth.message}</span>
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                type="text"
                placeholder="Bengaluru"
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.city)}
                {...register("city")}
              />
              {errors.city ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.city.message}</span>
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Financial Profile */}
        <Card className="rounded-xl border bg-card p-5 shadow-sm">
          <CardHeader className="p-0 pb-5">
            <CardTitle className="text-lg font-semibold">
              Employment &amp; Financial Baseline
            </CardTitle>
            <CardDescription>
              Used as default values when estimating loan eligibility. You can
              always review and confirm them before any calculation.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="employmentType">Employment type</Label>
                <Controller
                  control={control}
                  name="employmentType"
                  render={({ field }) => (
                    <Select
                      value={field.value ?? ""}
                      onValueChange={(val) => field.onChange(val ?? "")}
                    >
                      <SelectTrigger
                        id="employmentType"
                        className="h-10 w-full rounded-lg"
                      >
                        <SelectValue placeholder="Select employment type">
                          {field.value
                            ? EMPLOYMENT_LABEL_MAP[field.value] ?? field.value
                            : "Select employment type"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {EMPLOYMENT_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {option.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {errors.employmentType ? (
                  <p className="flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{errors.employmentType.message}</span>
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="employerName">Employer / Business name</Label>
                <Input
                  id="employerName"
                  type="text"
                  placeholder="Acme Tech Pvt Ltd"
                  className="h-10 rounded-lg"
                  aria-invalid={Boolean(errors.employerName)}
                  {...register("employerName")}
                />
                {errors.employerName ? (
                  <p className="flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{errors.employerName.message}</span>
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="monthlyIncome">Monthly net income (INR)</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="monthlyIncome"
                    type="text"
                    inputMode="decimal"
                    placeholder="95000.00"
                    className="h-10 rounded-lg pl-7 tabular-nums"
                    aria-invalid={Boolean(errors.monthlyIncome)}
                    {...register("monthlyIncome")}
                  />
                </div>
                {errors.monthlyIncome ? (
                  <p className="flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{errors.monthlyIncome.message}</span>
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="existingMonthlyEmi">
                  Existing monthly EMIs (INR)
                </Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="existingMonthlyEmi"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="h-10 rounded-lg pl-7 tabular-nums"
                    aria-invalid={Boolean(errors.existingMonthlyEmi)}
                    {...register("existingMonthlyEmi")}
                  />
                </div>
                {errors.existingMonthlyEmi ? (
                  <p className="flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{errors.existingMonthlyEmi.message}</span>
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="otherMonthlyObligations">
                  Other monthly obligations (INR)
                </Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="otherMonthlyObligations"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    className="h-10 rounded-lg pl-7 tabular-nums"
                    aria-invalid={Boolean(errors.otherMonthlyObligations)}
                    {...register("otherMonthlyObligations")}
                  />
                </div>
                {errors.otherMonthlyObligations ? (
                  <p className="flex items-center gap-1 text-xs text-danger">
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{errors.otherMonthlyObligations.message}</span>
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col justify-center rounded-lg border border-border bg-muted/40 px-4 py-3">
                <span className="text-xs font-medium text-muted-foreground">
                  Total existing monthly obligations
                </span>
                <span className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                  {formatInr(totalObligations)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
              <Button
                type="submit"
                disabled={saveMutation.isPending || !isDirty}
                className="h-10 gap-2 rounded-lg px-5"
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="size-4" />
                    Save profile
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      {/* Consent Card */}
      <Card className="rounded-xl border bg-card p-5 shadow-sm">
        <CardHeader className="p-0 pb-4 flex flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              Financial Data Processing Consent
            </CardTitle>
            <CardDescription>
              Required before uploading or parsing bank and UPI statements.
            </CardDescription>
          </div>
          <Badge
            variant={
              profile.consentFinancialProcessing ? "default" : "secondary"
            }
            className="gap-1"
          >
            {profile.consentFinancialProcessing ? (
              <>
                <CheckCircle2 className="size-3" />
                Active
              </>
            ) : (
              "Not granted"
            )}
          </Badge>
        </CardHeader>
        <CardContent className="p-0 space-y-3">
          <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3.5">
            <Checkbox
              id="consentToggle"
              checked={profile.consentFinancialProcessing}
              disabled={consentMutation.isPending}
              onCheckedChange={(checked) =>
                consentMutation.mutate(checked === true)
              }
              className="mt-0.5"
            />
            <div className="space-y-1">
              <Label
                htmlFor="consentToggle"
                className="text-sm font-medium text-foreground cursor-pointer"
              >
                I consent to LoanWise processing my uploaded financial data to
                provide analytics and eligibility estimates.
              </Label>
              <p className="text-xs text-muted-foreground">
                {profile.consentAcceptedAt
                  ? `Last accepted on ${new Date(
                      profile.consentAcceptedAt
                    ).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}`
                  : "Consent has not been granted yet."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

