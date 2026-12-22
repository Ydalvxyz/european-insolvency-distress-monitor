export type SourceId =
  | "uk-gazette-insolvency"
  | "france-bodacc-insolvency"
  | "switzerland-shab-bankruptcy";

export const ALL_SOURCES: SourceId[] = [
  "uk-gazette-insolvency",
  "france-bodacc-insolvency",
  "switzerland-shab-bankruptcy",
];

export interface ActorInput {
  sources?: SourceId[];
  maxItems?: number;
  maxItemsPerSource?: number;
  keywords?: string[];
  sinceDate?: string;
}

export interface InsolvencyRecord {
  recordId: string;
  source: SourceId;
  sourceName: string;
  countryCode: "GB" | "FR" | "CH";
  jurisdiction: string;
  entityName: string;
  registrationNumber: string | null;
  noticeType: string;
  noticeCode: string | null;
  referenceId: string | null;
  courtOrOffice: string | null;
  location: string | null;
  publishedAt: string | null;
  language: string;
  summary: string;
  url: string;
  contentHash: string;
  scrapedAt: string;
  metadata: Record<string, unknown>;
}
