import { Category, TransactionType } from "@/generated/prisma/enums";
import type { CategorizeConfidence } from "@/lib/import/types";

interface CategoryRule {
  category: Category;
  typeFilter?: TransactionType;
  confidence: CategorizeConfidence;
  label: string;
  keywords: string[];
}

const RULES: CategoryRule[] = [
  {
    category: Category.SALARY,
    typeFilter: TransactionType.INCOME,
    confidence: "high",
    label: "Salary keyword",
    keywords: ["salary", "payroll", "stipend", "wages", "sal credit"],
  },
  {
    category: Category.FREELANCE_INCOME,
    typeFilter: TransactionType.INCOME,
    confidence: "medium",
    label: "Freelance keyword",
    keywords: ["freelance", "retainer", "consulting", "upwork", "fiverr", "invoice"],
  },
  {
    category: Category.BUSINESS_INCOME,
    typeFilter: TransactionType.INCOME,
    confidence: "medium",
    label: "Business income keyword",
    keywords: ["settlement", "merchant payout", "payout", "business", "client payment"],
  },
  {
    category: Category.EMI,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "EMI / Loan keyword",
    keywords: [
      "emi",
      "loan repayment",
      "nach",
      "ecs",
      "bajaj finserv",
      "auto loan",
      "home loan",
      "personal loan",
      "credila",
    ],
  },
  {
    category: Category.RENT,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Rent keyword",
    keywords: ["rent", "landlord", "nobroker", "society maintenance", "house rent"],
  },
  {
    category: Category.ELECTRICITY_BILLS,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Utility & Bills keyword",
    keywords: [
      "electricity",
      "bescom",
      "tneb",
      "msedcl",
      "tata power",
      "adani electricity",
      "recharge",
      "broadband",
      "fiber",
      "jiofiber",
      "airtel",
      "bsnl",
      "water bill",
      "gas bill",
      "bbps",
      "dth",
    ],
  },
  {
    category: Category.FOOD,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Food & Groceries keyword",
    keywords: [
      "swiggy",
      "zomato",
      "restaurant",
      "cafe",
      "coffee",
      "starbucks",
      "third wave",
      "dominos",
      "pizza",
      "kfc",
      "mcdonald",
      "bigbasket",
      "blinkit",
      "zepto",
      "instamart",
      "dmart",
      "grocer",
      "bakery",
    ],
  },
  {
    category: Category.TRAVEL,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Travel & Fuel keyword",
    keywords: [
      "uber",
      "ola",
      "rapido",
      "irctc",
      "metro",
      "indigo",
      "air india",
      "makemytrip",
      "redbus",
      "fuel",
      "petrol",
      "diesel",
      "indianoil",
      "hpcl",
      "bpcl",
      "fastag",
      "toll",
      "cab",
    ],
  },
  {
    category: Category.SHOPPING,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Shopping keyword",
    keywords: [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "nykaa",
      "meesho",
      "croma",
      "reliance digital",
      "decathlon",
      "ikea",
    ],
  },
  {
    category: Category.MEDICAL,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Medical keyword",
    keywords: [
      "pharmacy",
      "hospital",
      "apollo",
      "medplus",
      "pharmeasy",
      "1mg",
      "clinic",
      "doctor",
      "diagnostic",
      "dental",
      "health",
    ],
  },
  {
    category: Category.EDUCATION,
    typeFilter: TransactionType.EXPENSE,
    confidence: "high",
    label: "Education keyword",
    keywords: [
      "school",
      "college",
      "university",
      "tuition",
      "coursera",
      "udemy",
      "upgrad",
      "exam fee",
      "certification",
    ],
  },
];

export function categorizeTransaction(
  description: string,
  type: TransactionType
): {
  category: Category;
  confidence: CategorizeConfidence;
  matchedRule?: string;
} {
  const lower = description.toLowerCase();

  for (const rule of RULES) {
    if (rule.typeFilter && rule.typeFilter !== type) {
      continue;
    }
    const matchedKeyword = rule.keywords.find((kw) => lower.includes(kw));
    if (matchedKeyword) {
      return {
        category: rule.category,
        confidence: rule.confidence,
        matchedRule: `${rule.label} ("${matchedKeyword}")`,
      };
    }
  }

  return {
    category: Category.OTHER,
    confidence: "low",
  };
}
