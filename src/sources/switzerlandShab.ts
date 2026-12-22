import type { InsolvencyRecord } from "../types.js";
import {
  computeContentHash,
  computeRecordId,
  fetchJsonWithRetry,
  normalizeDateToIso,
  stripHtml,
} from "../utils.js";

interface ShabItem {
  meta?: {
    id?: string;
    rubric?: string;
    subRubric?: string;
    language?: string;
    publicationNumber?: string;
    publicationState?: string;
    publicationDate?: string;
    cantons?: string[];
    title?: Record<string, string>;
    legalRemedy?: string | null;
    dossierReference?: string | null;
    registrationOffice?: {
      displayName?: string;
      town?: string;
      swissZipCode?: string;
      uid?: string | null;
    } | null;
  };
}

interface ShabResponse {
  total?: number;
  content?: ShabItem[];
}

const SHAB_SUBRUBRIC_LABELS: Record<string, string> = {
  KK01: "Preliminary Bankruptcy Announcement",
  KK02: "Bankruptcy Publication & Call to Creditors",
  KK03: "Suspension of Bankruptcy Proceedings (Lack of Assets)",
  KK04: "Schedule of Claims & Distribution List",
  KK05: "Bankruptcy Auction Notice",
  KK06: "Closure of Bankruptcy Proceedings",
  KK07: "Revocation of Bankruptcy",
  KK08: "Bankruptcy Publication (Other)",
  KK09: "Call to Creditors in Liquidation",
  KK10: "Supplementary Bankruptcy Notice",
};

export function extractSwissEntityFromTitle(title: string): string {
  // SHAB titles look like "Bankruptcy publication/call to creditors Example AG" or "Konkurspublikation/Schuldenruf Example GmbH"
  const prefixes = [
    /^Bankruptcy publication\/call to creditors\s+/i,
    /^Preliminary bankruptcy announcement\s+/i,
    /^Suspension of bankruptcy proceedings\s+/i,
    /^Schedule of claims.*?\s+/i,
    /^Closure of bankruptcy proceedings\s+/i,
    /^Konkurspublikation\/Schuldenruf\s+/i,
    /^Vorläufige Konkursanzeige\s+/i,
    /^Einstellung des Konkursverfahrens\s+/i,
    /^Kollokationsplan.*?\s+/i,
    /^Schluss des Konkursverfahrens\s+/i,
    /^Publication de faillite\/appel aux créanciers\s+/i,
  ];
  let cleaned = title.trim();
  for (const re of prefixes) {
    cleaned = cleaned.replace(re, "");
  }
  return cleaned.trim() || title.trim();
}

export function normalizeShabItem(item: ShabItem, scrapedAt: string): InsolvencyRecord | null {
  const meta = item.meta;
  if (!meta?.id) return null;

  const titleEn = meta.title?.en?.trim() || "";
  const titleLocal = meta.title?.[meta.language ?? "de"]?.trim() || meta.title?.de?.trim() || meta.title?.fr?.trim() || "";
  const primaryTitle = titleEn || titleLocal;
  if (!primaryTitle) return null;

  const entityName = extractSwissEntityFromTitle(primaryTitle);
  const subRubric = meta.subRubric ?? meta.rubric ?? "KK";
  const noticeType = SHAB_SUBRUBRIC_LABELS[subRubric] ?? `Swiss Bankruptcy Notice (${subRubric})`;
  const referenceId = meta.publicationNumber ?? meta.id;
  const publishedAt = normalizeDateToIso(meta.publicationDate);
  const office = meta.registrationOffice;
  const cantons = meta.cantons ?? [];
  const locationParts = [office?.town, cantons.length > 0 ? `Canton ${cantons.join("/")}` : null].filter(Boolean);
  const location = locationParts.length > 0 ? locationParts.join(", ") : "Switzerland";

  const summary = stripHtml(
    [
      primaryTitle,
      titleLocal && titleLocal !== primaryTitle ? `(${titleLocal})` : null,
      office?.displayName ? `Office: ${office.displayName}` : null,
      meta.legalRemedy ? meta.legalRemedy.slice(0, 450) : null,
    ]
      .filter(Boolean)
      .join(" — ")
  ).slice(0, 1200);

  const url = `https://www.shab.ch/#!/search/publications/detail/${meta.id}`;
  const recordId = computeRecordId("switzerland-shab-bankruptcy", meta.id);
  const contentHash = computeContentHash({
    source: "switzerland-shab-bankruptcy",
    entityName,
    noticeType,
    summary,
    url,
    publishedAt,
    referenceId,
  });

  return {
    recordId,
    source: "switzerland-shab-bankruptcy",
    sourceName: "Switzerland SHAB / SOGC (Bankruptcies)",
    countryCode: "CH",
    jurisdiction: "Switzerland",
    entityName,
    registrationNumber: office?.uid ?? null,
    noticeType,
    noticeCode: subRubric,
    referenceId,
    courtOrOffice: office?.displayName ?? null,
    location,
    publishedAt,
    language: meta.language ?? "de",
    summary,
    url,
    contentHash,
    scrapedAt,
    metadata: {
      shabId: meta.id,
      rubric: meta.rubric ?? null,
      subRubric: meta.subRubric ?? null,
      cantons,
      dossierReference: meta.dossierReference ?? null,
      titleLocalized: titleLocal || null,
    },
  };
}

export async function fetchSwitzerlandShabBankruptcy(limit: number, scrapedAt: string): Promise<InsolvencyRecord[]> {
  const fetchSize = Math.min(100, Math.max(20, limit * 2));
  const url = `https://www.shab.ch/api/v1/publications?rubrics=KK&publicationStates=PUBLISHED&pageRequest.size=${fetchSize}`;
  const data = await fetchJsonWithRetry<ShabResponse>(url);
  const items = data.content ?? [];

  const records: InsolvencyRecord[] = [];
  for (const item of items) {
    const rec = normalizeShabItem(item, scrapedAt);
    if (rec) records.push(rec);
  }
  return records;
}
