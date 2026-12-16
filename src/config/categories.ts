import {
  Category,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";

export const CATEGORY_LABELS: Record<Category, string> = {
  FOOD: "Food & Dining",
  SHOPPING: "Shopping",
  TRAVEL: "Travel & Commute",
  RENT: "Rent",
  ELECTRICITY_BILLS: "Electricity & Bills",
  EDUCATION: "Education",
  MEDICAL: "Medical",
  EMI: "EMI / Loan Repayment",
  SALARY: "Salary",
  BUSINESS_INCOME: "Business Income",
  FREELANCE_INCOME: "Freelance Income",
  OTHER: "Other",
};

export const INCOME_CATEGORIES: Category[] = [
  Category.SALARY,
  Category.BUSINESS_INCOME,
  Category.FREELANCE_INCOME,
  Category.OTHER,
];

export const EXPENSE_CATEGORIES: Category[] = [
  Category.FOOD,
  Category.SHOPPING,
  Category.TRAVEL,
  Category.RENT,
  Category.ELECTRICITY_BILLS,
  Category.EDUCATION,
  Category.MEDICAL,
  Category.EMI,
  Category.OTHER,
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  UPI: "UPI",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  CASH: "Cash",
  OTHER: "Other",
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
};

export const TRANSACTION_SOURCE_LABELS: Record<TransactionSource, string> = {
  MANUAL: "Manual",
  IMPORT: "Imported",
  AGGREGATOR_DEMO: "Demo",
};

export function getCategoriesForType(type: TransactionType): Category[] {
  return type === TransactionType.INCOME ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}
