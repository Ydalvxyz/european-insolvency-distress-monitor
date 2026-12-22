import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import { normalizeBodaccRecord } from "../src/sources/franceBodacc.js";
import { extractSwissEntityFromTitle, normalizeShabItem } from "../src/sources/switzerlandShab.js";
import { extractUkCompanyNumber, normalizeUkGazetteEntry } from "../src/sources/ukGazette.js";
import { matchesFilters, normalizeDateToIso } from "../src/utils.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const datasetSchemaRaw = JSON.parse(
  readFileSync(resolve(__dirname, "../.actor/dataset_schema.json"), "utf8")
);
const ajv = new Ajv({ strict: false });
const validateRecord = ajv.compile(datasetSchemaRaw.fields);

test("extractUkCompanyNumber parses Companies House numbers", () => {
  assert.equal(extractUkCompanyNumber("MTS ELECTRICAL LTD (Company Number: 06849443) trading"), "06849443");
  assert.equal(extractUkCompanyNumber("SCOTIA VENTURES LTD (Company Number: SC123456)"), "SC123456");
  assert.equal(extractUkCompanyNumber("No company number listed"), null);
});

test("normalizeUkGazetteEntry emits schema-valid record including null optional fields", () => {
  const rec = normalizeUkGazetteEntry(
    {
      id: "https://www.thegazette.co.uk/id/notice/5279379",
      title: "EXAMPLE LOGISTICS LTD",
      published: "2026-12-22T14:20:16",
      "f:notice-code": "2441",
      category: { "@term": "Resolutions for Winding Up" },
      link: [{ "@href": "https://www.thegazette.co.uk/notice/5279379" }],
      content: "<div><p>EXAMPLE LOGISTICS LTD resolution without company number.</p></div>",
    },
    "2026-12-22T20:00:00.000Z"
  );
  assert.ok(rec);
  assert.equal(rec.countryCode, "GB");
  assert.equal(rec.registrationNumber, null);
  assert.equal(validateRecord(rec), true, JSON.stringify(validateRecord.errors));
});

test("normalizeBodaccRecord emits schema-valid record with null registre", () => {
  const rec = normalizeBodaccRecord(
    {
      id: "A202602455674",
      dateparution: "2026-12-22",
      familleavis: "collective",
      familleavis_lib: "Procédures collectives",
      departement_nom_officiel: "Bouches-du-Rhône",
      tribunal: "Greffe du Tribunal de Commerce de Marseille",
      commercant: "ATELIER EXEMPLE SAS",
      ville: "Marseille",
      registre: null,
      jugement: JSON.stringify({ nature: "Jugement d'ouverture de liquidation judiciaire", date: "2026-12-18" }),
      url_complete: "https://www.bodacc.fr/pages/annonces-commerciales-detail/?q.id=id:A202602455674",
    },
    "2026-12-22T20:00:00.000Z"
  );
  assert.ok(rec);
  assert.equal(rec.countryCode, "FR");
  assert.equal(rec.registrationNumber, null);
  assert.equal(validateRecord(rec), true, JSON.stringify(validateRecord.errors));
});

test("normalizeShabItem extracts Swiss entity and validates against dataset_schema.json", () => {
  assert.equal(
    extractSwissEntityFromTitle("Bankruptcy publication/call to creditors Alpine Tech AG"),
    "Alpine Tech AG"
  );
  const rec = normalizeShabItem(
    {
      meta: {
        id: "0597ded9-9962-4373-be7b-67f32ed4ff92",
        rubric: "KK",
        subRubric: "KK02",
        language: "de",
        publicationNumber: "KK02-0000063713",
        publicationDate: "2026-12-22T00:00:00.000Z",
        cantons: ["AG"],
        title: {
          en: "Bankruptcy publication/call to creditors Alpine Tech AG",
          de: "Konkurspublikation/Schuldenruf Alpine Tech AG",
        },
        registrationOffice: {
          displayName: "Konkursamt Aargau",
          town: "Aarau",
          uid: null,
        },
      },
    },
    "2026-12-22T20:00:00.000Z"
  );
  assert.ok(rec);
  assert.equal(rec.countryCode, "CH");
  assert.equal(rec.entityName, "Alpine Tech AG");
  assert.equal(rec.registrationNumber, null);
  assert.equal(validateRecord(rec), true, JSON.stringify(validateRecord.errors));
});

test("matchesFilters applies keyword and sinceDate filters", () => {
  const rec = normalizeBodaccRecord(
    {
      id: "A202602455674",
      dateparution: "2026-12-20",
      commercant: "NORDIC SOLAR SAS",
      tribunal: "Tribunal de Commerce de Lyon",
    },
    "2026-12-22T20:00:00.000Z"
  );
  assert.ok(rec);
  assert.equal(matchesFilters(rec, { keywords: ["solar"], sinceDate: "2026-12-01" }), true);
  assert.equal(matchesFilters(rec, { keywords: ["maritime"] }), false);
  assert.equal(matchesFilters(rec, { sinceDate: "2026-12-21" }), false);
  assert.equal(normalizeDateToIso("2026-12-22"), "2026-12-22T00:00:00.000Z");
});
