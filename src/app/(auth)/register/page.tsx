"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { registerSchema, type RegisterInput } from "@/lib/validators/auth";

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  barClass: string;
} {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) && password.length >= 10) score += 1;

  if (score <= 1) return { score: 1, label: "Weak", barClass: "bg-danger w-1/4" };
  if (score === 2) return { score: 2, label: "Fair", barClass: "bg-warning w-2/4" };
  if (score === 3 || score === 4) {
    return { score: 3, label: "Good", barClass: "bg-info w-3/4" };
  }
  return { score: 4, label: "Strong", barClass: "bg-success w-full" };
}

export default function RegisterPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const passwordValue = useWatch({ control, name: "password" }) ?? "";
  const strength = getPasswordStrength(passwordValue);

  const onSubmit = async (values: RegisterInput) => {
    setFormError(null);

    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const payload = (await response.json().catch(() => null)) as
      | { data: { id: string } }
      | {
          error: {
            code: string;
            message: string;
            fieldErrors?: Record<string, string[]>;
          };
        }
      | null;

    if (!response.ok || !payload || "error" in payload) {
      const err = payload && "error" in payload ? payload.error : null;
      if (err?.fieldErrors) {
        for (const [field, messages] of Object.entries(err.fieldErrors)) {
          if (messages[0] && field in values) {
            setError(field as keyof RegisterInput, { message: messages[0] });
          }
        }
      }
      setFormError(
        err?.message ?? "Unable to create your account. Please try again."
      );
      return;
    }

    const signInResult = await signIn("credentials", {
      email: values.email,
      password: values.password,
      redirect: false,
    });

    if (signInResult?.error) {
      toast.success("Account created! Please sign in.");
      router.push("/login");
      return;
    }

    toast.success("Account created. Welcome to LoanWise!");
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Create your LoanWise account
        </h1>
        <p className="text-sm text-muted-foreground">
          Start tracking your cash flow and estimating loan eligibility in INR.
        </p>
      </div>

      {formError ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle className="size-4" />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="name">
            Full name <span className="text-danger">*</span>
          </Label>
          <Input
            id="name"
            type="text"
            autoComplete="name"
            placeholder="Aarav Sharma"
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
          <Label htmlFor="email">
            Email address <span className="text-danger">*</span>
          </Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="aarav@example.com"
            className="h-10 rounded-lg"
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email ? (
            <p className="flex items-center gap-1 text-xs text-danger">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errors.email.message}</span>
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">
            Password <span className="text-danger">*</span>
          </Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Min 8 chars, upper, lower & number"
              className="h-10 rounded-lg pr-10"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {passwordValue.length > 0 ? (
            <div className="space-y-1 pt-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full transition-all duration-200",
                    strength.barClass
                  )}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Strength: <span className="font-medium text-foreground">{strength.label}</span>
              </p>
            </div>
          ) : null}
          {errors.password ? (
            <p className="flex items-center gap-1 text-xs text-danger">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errors.password.message}</span>
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">
            Confirm password <span className="text-danger">*</span>
          </Label>
          <Input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            className="h-10 rounded-lg"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? (
            <p className="flex items-center gap-1 text-xs text-danger">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errors.confirmPassword.message}</span>
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-start gap-2.5">
            <Controller
              control={control}
              name="acceptTerms"
              render={({ field }) => (
                <Checkbox
                  id="acceptTerms"
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  aria-invalid={Boolean(errors.acceptTerms)}
                  className="mt-0.5"
                />
              )}
            />
            <Label
              htmlFor="acceptTerms"
              className="text-xs leading-relaxed font-normal text-muted-foreground cursor-pointer"
            >
              I agree to the Terms of Use and consent to LoanWise processing my
              financial data to provide cash-flow analytics and loan eligibility
              estimates.
            </Label>
          </div>
          {errors.acceptTerms ? (
            <p className="flex items-center gap-1 text-xs text-danger">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{errors.acceptTerms.message}</span>
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="h-10 w-full rounded-lg font-medium"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

