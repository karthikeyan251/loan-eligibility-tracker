import { PaymentMethod } from "@/generated/prisma/enums";
import type {
  AmountStyle,
  ColumnMappingConfig,
  DateFormatOption,
  SourcePlatform,
} from "@/lib/import/types";

export interface PlatformPresetDefinition {
  platform: SourcePlatform;
  label: string;
  defaultPaymentMethod: PaymentMethod;
  defaultDateFormat: DateFormatOption;
  preferredAmountStyle: AmountStyle;
  exportHelp: string;
  aliases: {
    date: string[];
    description: string[];
    amount: string[];
    debit: string[];
    credit: string[];
    type: string[];
    status: string[];
  };
}

export const PLATFORM_PRESETS: Record<SourcePlatform, PlatformPresetDefinition> = {
  GOOGLE_PAY: {
    platform: "GOOGLE_PAY",
    label: "Google Pay (GPay)",
    defaultPaymentMethod: PaymentMethod.UPI,
    defaultDateFormat: "DD/MM/YYYY",
    preferredAmountStyle: "amount_with_type",
    exportHelp:
      "Export your Google Pay activity from Google Takeout (JSON/CSV) or convert your exported transaction CSV. Always verify column mapping below.",
    aliases: {
      date: ["date", "txn date", "transaction date", "time", "created at"],
      description: ["description", "details", "title", "merchant", "narration", "paid to", "remark"],
      amount: ["amount", "amt", "value", "transaction amount"],
      debit: ["debit", "withdrawal", "paid", "dr"],
      credit: ["credit", "deposit", "received", "cr"],
      type: ["type", "dr/cr", "direction", "transaction type"],
      status: ["status", "state", "txn status"],
    },
  },
  PHONEPE: {
    platform: "PHONEPE",
    label: "PhonePe",
    defaultPaymentMethod: PaymentMethod.UPI,
    defaultDateFormat: "DD/MM/YYYY",
    preferredAmountStyle: "amount_with_type",
    exportHelp:
      "Download your PhonePe statement PDF or convert it to CSV/XLSX from PhonePe History > Download Statement.",
    aliases: {
      date: ["date", "transaction date", "txn date", "timestamp"],
      description: ["transaction details", "details", "description", "narration", "merchant", "remarks"],
      amount: ["amount", "amount (inr)", "inr", "value"],
      debit: ["debit", "paid", "dr"],
      credit: ["credit", "received", "cr"],
      type: ["type", "debit/credit", "dr/cr"],
      status: ["status", "payment status"],
    },
  },
  BHIM: {
    platform: "BHIM",
    label: "BHIM UPI",
    defaultPaymentMethod: PaymentMethod.UPI,
    defaultDateFormat: "DD/MM/YYYY",
    preferredAmountStyle: "amount_with_type",
    exportHelp:
      "Export transactions from BHIM or your linked bank's UPI ledger as CSV/XLSX.",
    aliases: {
      date: ["date", "txn date", "transaction date"],
      description: ["remarks", "description", "narration", "particulars", "payee"],
      amount: ["amount", "txn amount"],
      debit: ["debit", "dr"],
      credit: ["credit", "cr"],
      type: ["type", "dr/cr"],
      status: ["status", "txn status"],
    },
  },
  PAYTM: {
    platform: "PAYTM",
    label: "Paytm",
    defaultPaymentMethod: PaymentMethod.UPI,
    defaultDateFormat: "DD/MM/YYYY",
    preferredAmountStyle: "separate_debit_credit",
    exportHelp:
      "Open Paytm Passbook > Request Statement (XLSX/CSV/PDF) and upload the file here.",
    aliases: {
      date: ["date", "txn date", "date & time"],
      description: ["activity", "description", "transaction details", "source/destination", "remarks"],
      amount: ["amount", "txn amount"],
      debit: ["debit", "withdrawal", "paid"],
      credit: ["credit", "deposit", "received"],
      type: ["type", "dr/cr"],
      status: ["status"],
    },
  },
  BANK: {
    platform: "BANK",
    label: "Bank Statement (HDFC, SBI, ICICI, Axis, etc.)",
    defaultPaymentMethod: PaymentMethod.BANK_TRANSFER,
    defaultDateFormat: "DD/MM/YYYY",
    preferredAmountStyle: "separate_debit_credit",
    exportHelp:
      "Download your bank account statement in CSV or XLSX format from net banking (PDF is supported best-effort).",
    aliases: {
      date: ["txn date", "transaction date", "value date", "date", "tran date"],
      description: ["narration", "particulars", "description", "details", "remarks", "cheque/ref no"],
      amount: ["amount", "amount (inr)", "txn amount"],
      debit: ["withdrawal amt.", "withdrawal", "debit", "debit amount", "dr", "withdrawal amt"],
      credit: ["deposit amt.", "deposit", "credit", "credit amount", "cr", "deposit amt"],
      type: ["dr/cr", "type", "cr/dr"],
      status: ["status"],
    },
  },
  OTHER: {
    platform: "OTHER",
    label: "Other / Custom Statement",
    defaultPaymentMethod: PaymentMethod.OTHER,
    defaultDateFormat: "AUTO",
    preferredAmountStyle: "single_signed",
    exportHelp:
      "Upload any CSV, XLSX, or tabular PDF statement and map the columns manually.",
    aliases: {
      date: ["date", "txn date", "transaction date", "value date"],
      description: ["description", "narration", "particulars", "details", "memo"],
      amount: ["amount", "value", "inr"],
      debit: ["debit", "withdrawal", "dr"],
      credit: ["credit", "deposit", "cr"],
      type: ["type", "dr/cr"],
      status: ["status"],
    },
  },
};

function findBestHeader(headers: string[], aliases: string[]): string | undefined {
  const lowerMap = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase() }));
  for (const alias of aliases) {
    const exact = lowerMap.find((h) => h.norm === alias);
    if (exact) return exact.raw;
  }
  for (const alias of aliases) {
    const partial = lowerMap.find(
      (h) => h.norm.includes(alias) || alias.includes(h.norm)
    );
    if (partial) return partial.raw;
  }
  return undefined;
}

export function suggestMappingFromHeaders(
  headers: string[],
  platform: SourcePlatform,
  activeSheet?: string
): ColumnMappingConfig {
  const preset = PLATFORM_PRESETS[platform] ?? PLATFORM_PRESETS.OTHER;

  const dateColumn =
    findBestHeader(headers, preset.aliases.date) ?? headers[0] ?? "";
  const descriptionColumn =
    findBestHeader(headers, preset.aliases.description) ??
    headers.find((h) => h !== dateColumn) ??
    headers[0] ??
    "";

  const debitColumn = findBestHeader(headers, preset.aliases.debit);
  const creditColumn = findBestHeader(headers, preset.aliases.credit);
  const amountColumn = findBestHeader(headers, preset.aliases.amount);
  const typeColumn = findBestHeader(headers, preset.aliases.type);
  const statusColumn = findBestHeader(headers, preset.aliases.status);

  let amountStyle: AmountStyle = preset.preferredAmountStyle;
  if (debitColumn && creditColumn) {
    amountStyle = "separate_debit_credit";
  } else if (amountColumn && typeColumn) {
    amountStyle = "amount_with_type";
  } else if (amountColumn) {
    amountStyle = "single_signed";
  }

  return {
    ...(activeSheet ? { sheetName: activeSheet } : {}),
    dateColumn,
    descriptionColumn,
    amountStyle,
    amountColumn,
    debitColumn,
    creditColumn,
    typeColumn,
    statusColumn,
    dateFormat: preset.defaultDateFormat,
  };
}
