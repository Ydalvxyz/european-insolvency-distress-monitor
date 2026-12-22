import type { InsolvencyRecord } from "../types.js";
import {
  computeContentHash,
  computeRecordId,
  fetchJsonWithRetry,
  normalizeDateToIso,
  safeJsonParse,
} from "../utils.js";

interface BodaccRecord {
  id?: string;
  dateparution?: string;
  numeroannonce?: number;
  typeavis_lib?: string;
  familleavis?: string;
  familleavis_lib?: string;
  numerodepartement?: string;
  departement_nom_officiel?: string;
  region_nom_officiel?: string;
  tribunal?: string;
  commercant?: string;
  ville?: string;
  cp?: string;
  registre?: string[] | string | null;
  jugement?: string | null;
  listepersonnes?: string | null;
  url_complete?: string;
}

interface BodaccResponse {
  total_count?: number;
  results?: BodaccRecord[];
}

export function normalizeBodaccRecord(item: BodaccRecord, scrapedAt: string): InsolvencyRecord | null {
  const personnes = safeJsonParse<{ personne?: { denomination?: string; nom?: string; activite?: string; formeJuridique?: string } }>(
    item.listepersonnes
  );
  const jugement = safeJsonParse<{ famille?: string; nature?: string; date?: string; complementJugement?: string }>(
    item.jugement
  );

  const entityName = (
    item.commercant ||
    personnes?.personne?.denomination ||
    personnes?.personne?.nom ||
    ""
  ).trim();
  if (!entityName) return null;

  let registrationNumber: string | null = null;
  if (Array.isArray(item.registre) && item.registre.length > 0) {
    registrationNumber = item.registre.join(" / ");
  } else if (typeof item.registre === "string" && item.registre.trim()) {
    registrationNumber = item.registre.trim();
  }

  const noticeType = jugement?.nature || jugement?.famille || item.familleavis_lib || "Procédures collectives";
  const referenceId = item.id ?? (item.numeroannonce ? String(item.numeroannonce) : null);
  const publishedAt = normalizeDateToIso(item.dateparution);
  const locationParts = [item.ville, item.departement_nom_officiel, item.region_nom_officiel]
    .map((p) => p?.trim())
    .filter(Boolean);
  const location = locationParts.length > 0 ? locationParts.join(", ") : null;

  const summaryParts = [
    noticeType,
    jugement?.date ? `Judgment date: ${jugement.date}` : null,
    personnes?.personne?.formeJuridique ? `Legal form: ${personnes.personne.formeJuridique}` : null,
    personnes?.personne?.activite ? `Activity: ${personnes.personne.activite}` : null,
    jugement?.complementJugement ?? null,
  ].filter(Boolean);

  const summary = summaryParts.join(" — ").slice(0, 1200) || `${entityName}: ${noticeType}`;
  const url = item.url_complete || `https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:${encodeURIComponent(item.id ?? "")}`;

  const recordId = computeRecordId("france-bodacc-insolvency", referenceId ?? `${entityName}-${publishedAt ?? ""}`);
  const contentHash = computeContentHash({
    source: "france-bodacc-insolvency",
    entityName,
    noticeType,
    summary,
    url,
    publishedAt,
    referenceId,
  });

  return {
    recordId,
    source: "france-bodacc-insolvency",
    sourceName: "France BODACC (Procédures Collectives)",
    countryCode: "FR",
    jurisdiction: "France",
    entityName,
    registrationNumber,
    noticeType,
    noticeCode: item.familleavis ?? null,
    referenceId,
    courtOrOffice: item.tribunal ?? null,
    location,
    publishedAt,
    language: "fr",
    summary,
    url,
    contentHash,
    scrapedAt,
    metadata: {
      departmentCode: item.numerodepartement ?? null,
      postalCode: item.cp ?? null,
      noticeStatus: item.typeavis_lib ?? null,
      judgmentDate: jugement?.date ?? null,
      legalForm: personnes?.personne?.formeJuridique ?? null,
    },
  };
}

export async function fetchFranceBodaccInsolvency(limit: number, scrapedAt: string): Promise<InsolvencyRecord[]> {
  const fetchSize = Math.min(100, Math.max(20, limit * 2));
  const url =
    "https://bodacc-datadila.opendatasoft.com/api/explore/v2.1/catalog/datasets/annonces-commerciales/records" +
    `?where=familleavis%3D%22collective%22&order_by=dateparution%20DESC&limit=${fetchSize}`;
  const data = await fetchJsonWithRetry<BodaccResponse>(url);
  const results = data.results ?? [];

  const records: InsolvencyRecord[] = [];
  for (const item of results) {
    const rec = normalizeBodaccRecord(item, scrapedAt);
    if (rec) records.push(rec);
  }
  return records;
}
