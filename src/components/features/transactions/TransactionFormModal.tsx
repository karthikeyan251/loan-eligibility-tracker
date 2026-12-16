"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  getCategoriesForType,
} from "@/config/categories";
import {
  Category,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";
import type { TransactionDto } from "@/lib/transactions/service";
import {
  transactionCreateSchema,
  type TransactionCreateInput,
} from "@/lib/validators/transaction";

interface TransactionFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTransaction?: TransactionDto | null;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function TransactionFormModal({
  open,
  onOpenChange,
  editingTransaction,
}: TransactionFormModalProps) {
  const queryClient = useQueryClient();
  const isEditing = Boolean(editingTransaction);
  const isImported =
    Boolean(editingTransaction) &&
    editingTransaction?.source !== TransactionSource.MANUAL;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors },
  } = useForm<TransactionCreateInput>({
    resolver: zodResolver(transactionCreateSchema),
    defaultValues: {
      amount: "",
      transactionType: TransactionType.EXPENSE,
      category: Category.FOOD,
      paymentMethod: PaymentMethod.UPI,
      description: "",
      transactionDate: getTodayIso(),
      isOwnAccountTransfer: false,
    },
  });

  React.useEffect(() => {
    if (!open) return;
    if (editingTransaction) {
      reset({
        amount: editingTransaction.amount,
        transactionType: editingTransaction.transactionType,
        category: editingTransaction.category,
        paymentMethod: editingTransaction.paymentMethod,
        description: editingTransaction.description,
        transactionDate: editingTransaction.transactionDate,
        isOwnAccountTransfer: editingTransaction.isOwnAccountTransfer,
      });
    } else {
      reset({
        amount: "",
        transactionType: TransactionType.EXPENSE,
        category: Category.FOOD,
        paymentMethod: PaymentMethod.UPI,
        description: "",
        transactionDate: getTodayIso(),
        isOwnAccountTransfer: false,
      });
    }
  }, [open, editingTransaction, reset]);

  const currentType =
    useWatch({ control, name: "transactionType" }) ?? TransactionType.EXPENSE;
  const currentCategory = useWatch({ control, name: "category" });

  const availableCategories = React.useMemo(
    () => getCategoriesForType(currentType),
    [currentType]
  );

  React.useEffect(() => {
    if (!availableCategories.includes(currentCategory)) {
      setValue("category", availableCategories[0], { shouldValidate: true });
    }
  }, [availableCategories, currentCategory, setValue]);

  const mutation = useMutation({
    mutationFn: async (values: TransactionCreateInput) => {
      const url = editingTransaction
        ? `/api/transactions/${editingTransaction.id}`
        : "/api/transactions";
      const method = editingTransaction ? "PATCH" : "POST";
      const payloadBody = isImported
        ? { category: values.category }
        : values;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await res.json().catch(() => null)) as
        | { data: TransactionDto }
        | {
            error: {
              message: string;
              fieldErrors?: Record<string, string[]>;
            };
          }
        | null;

      if (!res.ok || !payload || "error" in payload) {
        const err = payload && "error" in payload ? payload.error : undefined;
        if (err?.fieldErrors) {
          for (const [field, msgs] of Object.entries(err.fieldErrors)) {
            if (msgs[0]) {
              setError(field as keyof TransactionCreateInput, {
                message: msgs[0],
              });
            }
          }
        }
        throw new Error(err?.message ?? "Unable to save transaction.");
      }

      return payload.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["recent-transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success(
        isEditing ? "Transaction updated" : "Transaction added"
      );
      onOpenChange(false);
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const onFormSubmit = (values: TransactionCreateInput) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit transaction" : "Add transaction"}
          </DialogTitle>
          <DialogDescription>
            {isImported
              ? "Imported transactions preserve statement values; you can update the category below."
              : "Record an income or expense entry in ₹ INR."}
          </DialogDescription>
        </DialogHeader>

        {isImported ? (
          <Alert>
            <Info className="size-4 text-info" />
            <AlertDescription className="text-xs">
              This transaction came from a statement import or demo sync. Only
              its category can be modified; delete it if you need to remove it.
            </AlertDescription>
          </Alert>
        ) : null}

        <form
          onSubmit={handleSubmit(onFormSubmit)}
          className="space-y-4"
          noValidate
        >
          {/* Type Toggle */}
          <div className="space-y-1.5">
            <Label>
              Type <span className="text-danger">*</span>
            </Label>
            <Controller
              control={control}
              name="transactionType"
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-1">
                  <button
                    type="button"
                    disabled={isImported}
                    onClick={() => field.onChange(TransactionType.EXPENSE)}
                    className={cn(
                      "h-9 rounded-md text-sm font-medium transition-colors disabled:opacity-60",
                      field.value === TransactionType.EXPENSE
                        ? "bg-card text-danger shadow-sm ring-1 ring-border"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Expense
                  </button>
                  <button
                    type="button"
                    disabled={isImported}
                    onClick={() => field.onChange(TransactionType.INCOME)}
                    className={cn(
                      "h-9 rounded-md text-sm font-medium transition-colors disabled:opacity-60",
                      field.value === TransactionType.INCOME
                        ? "bg-card text-success shadow-sm ring-1 ring-border"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Income
                  </button>
                </div>
              )}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Amount */}
            <div className="space-y-1.5">
              <Label htmlFor="txn-amount">
                Amount (INR) <span className="text-danger">*</span>
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">
                  ₹
                </span>
                <Input
                  id="txn-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  disabled={isImported}
                  className="h-10 rounded-lg pl-7 tabular-nums"
                  aria-invalid={Boolean(errors.amount)}
                  {...register("amount")}
                />
              </div>
              {errors.amount ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.amount.message}</span>
                </p>
              ) : null}
            </div>

            {/* Date */}
            <div className="space-y-1.5">
              <Label htmlFor="txn-date">
                Date <span className="text-danger">*</span>
              </Label>
              <Input
                id="txn-date"
                type="date"
                max={getTodayIso()}
                disabled={isImported}
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.transactionDate)}
                {...register("transactionDate")}
              />
              {errors.transactionDate ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.transactionDate.message}</span>
                </p>
              ) : null}
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <Label htmlFor="txn-category">
                Category <span className="text-danger">*</span>
              </Label>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(val) => {
                      if (val) field.onChange(val as Category);
                    }}
                  >
                    <SelectTrigger
                      id="txn-category"
                      className="h-10 w-full rounded-lg"
                    >
                      <SelectValue>
                        {CATEGORY_LABELS[field.value] ?? field.value}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {availableCategories.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {CATEGORY_LABELS[cat]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.category ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.category.message}</span>
                </p>
              ) : null}
            </div>

            {/* Payment Method */}
            <div className="space-y-1.5">
              <Label htmlFor="txn-method">
                Payment method <span className="text-danger">*</span>
              </Label>
              <Controller
                control={control}
                name="paymentMethod"
                render={({ field }) => (
                  <Select
                    value={field.value}
                    disabled={isImported}
                    onValueChange={(val) => {
                      if (val) field.onChange(val as PaymentMethod);
                    }}
                  >
                    <SelectTrigger
                      id="txn-method"
                      className="h-10 w-full rounded-lg"
                    >
                      <SelectValue>
                        {PAYMENT_METHOD_LABELS[field.value] ?? field.value}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(PaymentMethod).map((method) => (
                        <SelectItem key={method} value={method}>
                          {PAYMENT_METHOD_LABELS[method]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            {/* Description */}
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="txn-description">
                Description <span className="text-danger">*</span>
              </Label>
              <Input
                id="txn-description"
                type="text"
                placeholder="e.g. Swiggy dinner or Monthly salary"
                disabled={isImported}
                className="h-10 rounded-lg"
                aria-invalid={Boolean(errors.description)}
                {...register("description")}
              />
              {errors.description ? (
                <p className="flex items-center gap-1 text-xs text-danger">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{errors.description.message}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <Controller
              control={control}
              name="isOwnAccountTransfer"
              render={({ field }) => (
                <Checkbox
                  id="txn-own-transfer"
                  disabled={isImported}
                  checked={Boolean(field.value)}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
              )}
            />
            <Label
              htmlFor="txn-own-transfer"
              className="text-xs font-normal text-muted-foreground cursor-pointer"
            >
              Own-account transfer (exclude from income/expense analytics)
            </Label>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={mutation.isPending}
              className="h-10 px-5"
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save changes"
              ) : (
                "Add transaction"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
