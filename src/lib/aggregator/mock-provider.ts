import { randomUUID } from "node:crypto";
import type {
  AggregatorConsentArtifact,
  AggregatorProvider,
  AggregatorProviderInfo,
} from "@/lib/aggregator/types";
import type { RawParsedRow } from "@/lib/import/types";

// DEMO-ONLY: Fictional Account Aggregator mock provider.
// Real RBI Account Aggregator integration requires licensed AA / FIU registration (e.g. Sahamati ecosystem).
const MOCK_PROVIDERS: AggregatorProviderInfo[] = [
  {
    id: "demo-hdfc",
    name: "HDFC Bank (Demo FIP)",
    fipId: "HDFC-FIP-DEMO",
    accountType: "Savings Account",
    maskedAccountHint: "XXXX 4821",
    isDemo: true,
  },
  {
    id: "demo-icici",
    name: "ICICI Bank (Demo FIP)",
    fipId: "ICICI-FIP-DEMO",
    accountType: "Savings Account",
    maskedAccountHint: "XXXX 9034",
    isDemo: true,
  },
  {
    id: "demo-sbi",
    name: "State Bank of India (Demo FIP)",
    fipId: "SBI-FIP-DEMO",
    accountType: "Savings Account",
    maskedAccountHint: "XXXX 1176",
    isDemo: true,
  },
  {
    id: "demo-axis",
    name: "Axis Bank (Demo FIP)",
    fipId: "AXIS-FIP-DEMO",
    accountType: "Savings Account",
    maskedAccountHint: "XXXX 6509",
    isDemo: true,
  },
];

function formatDateYmd(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// DEMO-ONLY: Returns fictional statement-style rows routed through the real import pipeline.
function buildMockRawRows(providerId: string): RawParsedRow[] {
  const today = new Date();
  const daysAgo = (d: number) => {
    const dt = new Date(today.getTime() - d * 24 * 60 * 60 * 1000);
    return formatDateYmd(dt);
  };

  const bankTag =
    MOCK_PROVIDERS.find((p) => p.id === providerId)?.name ?? "Demo Bank";

  const entries = [
    {
      date: daysAgo(26),
      desc: `NEFT SALARY CREDIT - ${bankTag}`,
      debit: "",
      credit: "95000.00",
      status: "SUCCESS",
    },
    {
      date: daysAgo(22),
      desc: "UPI/SWIGGY ORDER/BENGALURU",
      debit: "540.00",
      credit: "",
      status: "SUCCESS",
    },
    {
      date: daysAgo(19),
      desc: "BESCOM ELECTRICITY BILL BBPS",
      debit: "1890.00",
      credit: "",
      status: "SUCCESS",
    },
    {
      date: daysAgo(15),
      desc: "NACH AUTO LOAN EMI REPAYMENT",
      debit: "11250.00",
      credit: "",
      status: "SUCCESS",
    },
    {
      date: daysAgo(11),
      desc: "UPI/UBER INDIA/TRIP",
      debit: "345.00",
      credit: "",
      status: "SUCCESS",
    },
    {
      date: daysAgo(7),
      desc: "SELF TRANSFER TO SAVINGS ACCOUNT",
      debit: "8000.00",
      credit: "",
      status: "SUCCESS",
    },
    {
      date: daysAgo(3),
      desc: "APOLLO PHARMACY UPI",
      debit: "620.00",
      credit: "",
      status: "SUCCESS",
    },
  ];

  return entries.map((e, idx) => ({
    rowNumber: idx + 1,
    cells: {
      Date: e.date,
      Narration: e.desc,
      Debit: e.debit,
      Credit: e.credit,
      Status: e.status,
    },
  }));
}

export class MockAggregatorProvider implements AggregatorProvider {
  async listProviders(): Promise<AggregatorProviderInfo[]> {
    return MOCK_PROVIDERS;
  }

  async createConsent({
    providerId,
  }: {
    userId: string;
    providerId: string;
  }): Promise<AggregatorConsentArtifact> {
    const exists = MOCK_PROVIDERS.some((p) => p.id === providerId);
    if (!exists) {
      throw new Error("Unknown demo institution selected.");
    }

    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return {
      consentId: `demo-consent-${randomUUID()}`,
      providerId,
      status: "APPROVED",
      scope: ["PROFILE", "SUMMARY", "TRANSACTIONS"],
      dataRangeMonths: 3,
      purpose: "Personal cash-flow analytics & loan affordability estimation",
      expiresAt: expires.toISOString(),
      isDemo: true,
    };
  }

  async fetchTransactions({
    providerId,
  }: {
    userId: string;
    providerId: string;
    consentId: string;
  }): Promise<RawParsedRow[]> {
    return buildMockRawRows(providerId);
  }
}

export const mockAggregatorProvider = new MockAggregatorProvider();
