import type {
  Category,
  PaymentMethod,
  TransactionType,
} from "@/generated/prisma/enums";

export type SourcePlatform =
  | "GOOGLE_PAY"
  | "PHONEPE"
  | "BHIM"
  | "PAYTM"
  | "BANK"
  | "OTHER";

export type DateFormatOption =
  | "AUTO"
  | "DD/MM/YYYY"
  | "MM/DD/YYYY"
  | "YYYY-MM-DD"
  | "DD-MMM-YYYY";

export type AmountStyle =
  | "single_signed"
  | "separate_debit_credit"
  | "amount_with_type";

export interface ColumnMappingConfig {
  sheetName?: string;
  dateColumn: string;
  descriptionColumn: string;
  amountStyle: AmountStyle;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  typeColumn?: string;
  statusColumn?: string;
  dateFormat: DateFormatOption;
}

export interface RawParsedRow {
  rowNumber: number;
  cells: Record<string, string>;
}

export interface ParsedTableResult {
  headers: string[];
  rows: RawParsedRow[];
  sheets?: string[];
  activeSheet?: string;
  pdfBestEffort?: boolean;
  unsupportedPdfMessage?: string;
}

export interface NormalizedImportRow {
  rowNumber: number;
  dateIso: string;
  description: string;
  amount: string; // fixed 2-decimal positive Decimal string
  type: TransactionType;
  paymentMethod: PaymentMethod;
  rawRow: Record<string, string>;
}

export interface RowError {
  rowNumber: number;
  reason: string;
  rawRow?: Record<string, string>;
}

export type CategorizeConfidence = "high" | "medium" | "low";

export type DuplicateStatus =
  | "NONE"
  | "EXACT_DUPLICATE"
  | "POSSIBLE_DUPLICATE";

export type DuplicateResolution = "SKIP" | "KEEP_BOTH" | "MERGE";

export interface FuzzyMatchInfo {
  transactionId: string;
  dateIso: string;
  amount: string;
  description: string;
  category: Category;
  source: string;
  similarity: number;
}

export interface PreviewImportRow {
  rowNumber: number;
  dateIso: string;
  description: string;
  amount: string;
  type: TransactionType;
  paymentMethod: PaymentMethod;
  suggestedCategory: Category;
  confidence: CategorizeConfidence;
  matchedRule?: string;
  isOwnAccountTransfer: boolean;
  transferReason?: string;
  duplicateStatus: DuplicateStatus;
  duplicateReason?: string;
  fuzzyMatch?: FuzzyMatchInfo;
  defaultInclude: boolean;
  defaultResolution: DuplicateResolution;
}

export interface ImportPreviewSummary {
  totalParsed: number;
  importableCount: number;
  exactDuplicatesCount: number;
  possibleDuplicatesCount: number;
  transfersCount: number;
  errorCount: number;
  needsReviewCount: number;
  totalCredit: string;
  totalDebit: string;
}
