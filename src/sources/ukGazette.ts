import type { InsolvencyRecord } from "../types.js";
import {
  computeContentHash,
  computeRecordId,
  fetchJsonWithRetry,
  normalizeDateToIso,
  stripHtml,
} from "../utils.js";

interface GazetteLink {
  "@href"?: string;
  "@rel"?: string;
}

interface GazetteEntry {
  id?: string;
  title?: string;
  published?: string;
  updated?: string;
  "f:status"?: string;
  "f:notice-code"?: string;
  category?: { "@term"?: string } | Array<{ "@term"?: string }>;
  link?: GazetteLink | GazetteLink[];
  content?: string | { "#text"?: string };
}

interface GazetteResponse {
  entry?: GazetteEntry | GazetteEntry[];
}

export function extractUkCompanyNumber(text: string): string | null {
  const match = text.match(/Company\s+Number\s*[:#]?\s*((?:[A-Z]{2})?\d{6,8})\b/i);
  return match ? match[1].toUpperCase() : null;
}

export function extractGazetteUrl(entry: GazetteEntry): string {
  const links = Array.isArray(entry.link) ? entry.link : entry.link ? [entry.link] : [];
  const canonical = links.find((l) => !l["@rel"] && l["@href"]?.includes("/notice/"));
  if (canonical?.["@href"]) return canonical["@href"];
  if (entry.id) return entry.id.replace("/id/notice/", "/notice/");
  return "https://www.thegazette.co.uk/insolvency";
}

export function normalizeUkGazetteEntry(entry: GazetteEntry, scrapedAt: string): InsolvencyRecord | null {
  const entityName = stripHtml(entry.title ?? "");
  if (!entityName) return null;

  const rawContent = typeof entry.content === "string" ? entry.content : entry.content?.["#text"] ?? "";
  const summary = stripHtml(rawContent).slice(0, 1200) || entityName;
  const registrationNumber = extractUkCompanyNumber(summary);

  const categories = Array.isArray(entry.category)
    ? entry.category
    : entry.category
      ? [entry.category]
      : [];
  const noticeType = categories[0]?.["@term"]?.trim() || "Corporate Insolvency Notice";
  const noticeCode = entry["f:notice-code"] ? String(entry["f:notice-code"]) : null;
  const url = extractGazetteUrl(entry);
  const idMatch = url.match(/\/notice\/(\d+)/);
  const referenceId = idMatch ? idMatch[1] : entry.id ?? null;
  const publishedAt = normalizeDateToIso(entry.published ?? entry.updated);

  const recordId = computeRecordId("uk-gazette-insolvency", referenceId ?? `${entityName}-${publishedAt ?? ""}`);
  const contentHash = computeContentHash({
    source: "uk-gazette-insolvency",
    entityName,
    noticeType,
    summary,
    url,
    publishedAt,
    referenceId,
  });

  return {
    recordId,
    source: "uk-gazette-insolvency",
    sourceName: "UK The Gazette (Insolvency)",
    countryCode: "GB",
    jurisdiction: "United Kingdom",
    entityName,
    registrationNumber,
    noticeType,
    noticeCode,
    referenceId,
    courtOrOffice: "The London/Edinburgh/Belfast Gazette",
    location: "United Kingdom",
    publishedAt,
    language: "en",
    summary,
    url,
    contentHash,
    scrapedAt,
    metadata: {
      noticeStatus: entry["f:status"] ?? null,
      updatedAt: normalizeDateToIso(entry.updated),
    },
  };
}

export async function fetchUkGazetteInsolvency(limit: number, scrapedAt: string): Promise<InsolvencyRecord[]> {
  const pageSize = Math.min(100, Math.max(20, limit * 2));
  const url = `https://www.thegazette.co.uk/insolvency/notice/data.json?results-page-size=${pageSize}&results-page=1`;
  const data = await fetchJsonWithRetry<GazetteResponse>(url);
  const entries = Array.isArray(data.entry) ? data.entry : data.entry ? [data.entry] : [];

  const records: InsolvencyRecord[] = [];
  for (const entry of entries) {
    const rec = normalizeUkGazetteEntry(entry, scrapedAt);
    if (rec) records.push(rec);
  }
  return records;
}
