import type { RawParsedRow } from "@/lib/import/types";

export interface AggregatorProviderInfo {
  id: string;
  name: string;
  fipId: string;
  accountType: string;
  maskedAccountHint: string;
  isDemo: boolean;
}

export interface AggregatorConsentArtifact {
  consentId: string;
  providerId: string;
  status: "APPROVED";
  scope: string[];
  dataRangeMonths: number;
  purpose: string;
  expiresAt: string;
  isDemo: boolean;
}

export interface AggregatorProvider {
  listProviders(): Promise<AggregatorProviderInfo[]>;
  createConsent(params: {
    userId: string;
    providerId: string;
  }): Promise<AggregatorConsentArtifact>;
  fetchTransactions(params: {
    userId: string;
    providerId: string;
    consentId: string;
  }): Promise<RawParsedRow[]>;
}
