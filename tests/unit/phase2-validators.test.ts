import { describe, expect, it } from "vitest";
import {
  ApplicationStatus,
  Category,
  EmploymentType,
  LoanType,
  PaymentMethod,
  TransactionType,
} from "@/generated/prisma/enums";
import {
  adminStatusUpdateSchema,
  applicationCreateSchema,
  bulkDeleteTransactionsSchema,
  consentUpdateSchema,
  eligibilityInputSchema,
  emiInputSchema,
  loanCompareSchema,
  profileUpdateSchema,
  transactionCreateSchema,
  transactionQuerySchema,
} from "@/lib/validators";

describe("Profile & consent validators", () => {
  it("parses valid profile update with INR strings and optional nulls", () => {
    const parsed = profileUpdateSchema.safeParse({
      name: "Aarav Sharma",
      phone: "9876543210",
      dateOfBirth: "1994-06-15",
      city: "Bengaluru",
      employmentType: EmploymentType.SALARIED,
      employerName: "Apex Software India",
      monthlyIncome: "95,000.00",
      existingMonthlyEmi: "11,250",
      otherMonthlyObligations: "3500",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.monthlyIncome).toBe(95000);
      expect(parsed.data.existingMonthlyEmi).toBe(11250);
      expect(parsed.data.otherMonthlyObligations).toBe(3500);
    }
  });

  it("rejects invalid Indian mobile numbers and negative obligations", () => {
    const parsed = profileUpdateSchema.safeParse({
      name: "Aarav",
      phone: "12345",
      dateOfBirth: "2020-01-01", // under 18
      existingMonthlyEmi: -100,
      otherMonthlyObligations: 0,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const fields = parsed.error.issues.map((i) => i.path.join("."));
      expect(fields).toContain("phone");
      expect(fields).toContain("dateOfBirth");
      expect(fields).toContain("existingMonthlyEmi");
    }
  });

  it("validates consent update payload", () => {
    expect(consentUpdateSchema.safeParse({ consentFinancialProcessing: true }).success).toBe(true);
    expect(consentUpdateSchema.safeParse({ consentFinancialProcessing: "yes" }).success).toBe(false);
  });
});

describe("Transaction validators", () => {
  it("accepts valid manual transaction and rejects future dates or zero amount", () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const valid = transactionCreateSchema.safeParse({
      amount: "1,250.50",
      transactionType: TransactionType.EXPENSE,
      category: Category.FOOD,
      paymentMethod: PaymentMethod.UPI,
      description: "Swiggy lunch",
      transactionDate: todayIso,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.amount).toBe(1250.5);
    }

    const future = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const invalid = transactionCreateSchema.safeParse({
      amount: 0,
      transactionType: TransactionType.EXPENSE,
      category: Category.FOOD,
      paymentMethod: PaymentMethod.UPI,
      description: "A",
      transactionDate: future,
    });
    expect(invalid.success).toBe(false);
  });

  it("enforces pagination limits and bulk delete caps", () => {
    expect(transactionQuerySchema.safeParse({ page: 1, pageSize: 25 }).success).toBe(true);
    expect(transactionQuerySchema.safeParse({ pageSize: 500 }).success).toBe(false);
    expect(bulkDeleteTransactionsSchema.safeParse({ ids: [] }).success).toBe(false);
  });
});

describe("Loan & Application validators", () => {
  it("validates EMI, eligibility, and comparison bounds", () => {
    expect(
      emiInputSchema.safeParse({ principal: 1000000, annualRate: 10, tenureMonths: 60 }).success
    ).toBe(true);
    expect(
      emiInputSchema.safeParse({ principal: -1, annualRate: 60, tenureMonths: 500 }).success
    ).toBe(false);

    expect(
      eligibilityInputSchema.safeParse({
        monthlyIncome: 90000,
        existingMonthlyEmi: 5000,
        otherMonthlyObligations: 2000,
        desiredAmount: 500000,
        annualRate: 11.5,
        tenureMonths: 36,
      }).success
    ).toBe(true);

    expect(
      loanCompareSchema.safeParse({
        scenarios: [
          { label: "Bank A", principal: 500000, annualRate: 10.5, tenureMonths: 36 },
          { label: "Bank B", principal: 500000, annualRate: 11.2, tenureMonths: 48 },
        ],
      }).success
    ).toBe(true);
  });

  it("validates application creation and admin status comments", () => {
    expect(
      applicationCreateSchema.safeParse({
        loanType: LoanType.HOME,
        lenderName: "SBI Home Finance",
        requestedAmount: 4500000,
        interestRate: 8.65,
        tenureMonths: 240,
      }).success
    ).toBe(true);

    expect(
      adminStatusUpdateSchema.safeParse({
        status: ApplicationStatus.APPROVED,
        comment: "OK", // too short (< 3)
      }).success
    ).toBe(false);
  });
});

