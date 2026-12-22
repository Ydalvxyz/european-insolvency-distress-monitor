import { Actor, log } from "apify";
import { fetchFranceBodaccInsolvency } from "./sources/franceBodacc.js";
import { fetchSwitzerlandShabBankruptcy } from "./sources/switzerlandShab.js";
import { fetchUkGazetteInsolvency } from "./sources/ukGazette.js";
import { ALL_SOURCES, type ActorInput, type InsolvencyRecord, type SourceId } from "./types.js";
import { matchesFilters, safeCharge } from "./utils.js";

const PUSH_BATCH_SIZE = 25;

await Actor.init();

try {
  const input = (await Actor.getInput<ActorInput>()) ?? {};
  const requestedSources: SourceId[] =
    Array.isArray(input.sources) && input.sources.length > 0
      ? input.sources.filter((s): s is SourceId => ALL_SOURCES.includes(s))
      : ALL_SOURCES;

  const maxItems = Math.max(1, Math.min(1000, input.maxItems ?? 60));
  const maxItemsPerSource = Math.max(1, Math.min(200, input.maxItemsPerSource ?? 20));
  const keywords = input.keywords ?? [];
  const sinceDate = input.sinceDate?.trim() || undefined;
  const scrapedAt = new Date().toISOString();

  log.info("Starting European Corporate Insolvency & Distress Monitor", {
    sources: requestedSources,
    maxItems,
    maxItemsPerSource,
    keywords,
    sinceDate: sinceDate ?? null,
  });

  await safeCharge("run-start", 1);

  const seenIds = new Set<string>();
  const collected: InsolvencyRecord[] = [];
  const sourceStats: Record<string, { fetched: number; emitted: number; error?: string }> = {};

  for (const source of requestedSources) {
    if (collected.length >= maxItems) break;

    try {
      let rawRecords: InsolvencyRecord[] = [];
      if (source === "uk-gazette-insolvency") {
        rawRecords = await fetchUkGazetteInsolvency(maxItemsPerSource, scrapedAt);
      } else if (source === "france-bodacc-insolvency") {
        rawRecords = await fetchFranceBodaccInsolvency(maxItemsPerSource, scrapedAt);
      } else if (source === "switzerland-shab-bankruptcy") {
        rawRecords = await fetchSwitzerlandShabBankruptcy(maxItemsPerSource, scrapedAt);
      }

      let emittedForSource = 0;
      for (const rec of rawRecords) {
        if (collected.length >= maxItems || emittedForSource >= maxItemsPerSource) break;
        if (seenIds.has(rec.recordId)) continue;
        if (!matchesFilters(rec, { keywords, sinceDate })) continue;

        seenIds.add(rec.recordId);
        collected.push(rec);
        emittedForSource++;
      }

      sourceStats[source] = { fetched: rawRecords.length, emitted: emittedForSource };
      log.info(`Source "${source}" completed`, sourceStats[source]);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      sourceStats[source] = { fetched: 0, emitted: 0, error: message };
      log.error(`Source "${source}" failed: ${message}`);
    }
  }

  collected.sort((a, b) =>
    String(b.publishedAt ?? "").localeCompare(String(a.publishedAt ?? ""))
  );

  if (collected.length > 0) {
    for (let i = 0; i < collected.length; i += PUSH_BATCH_SIZE) {
      const batch = collected.slice(i, i + PUSH_BATCH_SIZE);
      await Actor.pushData(batch);
    }
    const charge = await safeCharge("insolvency-notice-extracted", collected.length);
    log.info("Pushed insolvency notices to dataset", {
      totalEmitted: collected.length,
      chargedCount: charge.chargedCount,
    });
  } else {
    log.warning("No insolvency notices matched the configured filters.");
  }

  await Actor.setValue("RUN_SUMMARY", {
    actor: "european-insolvency-distress-monitor",
    scrapedAt,
    totalEmitted: collected.length,
    sourcesRequested: requestedSources,
    sourceStats,
    filters: { keywords, sinceDate: sinceDate ?? null, maxItems, maxItemsPerSource },
  });

  await Actor.exit();
} catch (err) {
  log.exception(err as Error, "Actor failed");
  await Actor.fail((err as Error).message);
}
