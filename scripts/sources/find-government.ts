/**
 * Government place-list finder (DEC-080). Run: node --experimental-strip-types scripts/sources/find-government.ts
 *
 * Searches the national Socrata catalog for health-inspection and food-permit lists, maps each
 * list's columns by name and type, checks it live (current rows with coordinates, food places,
 * a name search that answers), measures the area it covers and its state, and writes:
 *   src/lib/place-sources.generated.ts  every list that passed, used automatically by the app
 *   scripts/sources/found-report.json   every list tried, with the result or the reason it failed
 * Rerun it to pick up new lists anywhere in the country; nothing in it names a city.
 * A list whose host does not answer is reported "unreachable" and kept from the last run.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { stateAt } from "../../src/lib/discovery.ts";
import {
  CATALOG_QUERIES,
  mapColumns,
  sourceId,
  trimmedBox,
  worthChecking,
  type CatalogEntry,
} from "../../src/lib/place-source-finder.ts";
import { boxAround, GOVERNMENT_SOURCES, readGovernment, type SocrataSource } from "../../src/lib/place-sources.ts";
import { FOUND_SOURCES } from "../../src/lib/place-sources.generated.ts";

const OUT = new URL("../../src/lib/place-sources.generated.ts", import.meta.url);
const REPORT = new URL("./found-report.json", import.meta.url);
const CREDITS = new URL("../../public/attribution.html", import.meta.url);
const UA = "Mozilla/5.0 (compatible; place-list-finder/1.0)";
const US_BOX = [18, -180, 72, -65] as [number, number, number, number];

type Result = { domain: string; dataset: string; name: string; outcome: string; places?: number; ms?: number; id?: string };

async function catalog(): Promise<CatalogEntry[]> {
  const seen = new Map<string, CatalogEntry>();
  for (const q of CATALOG_QUERIES) {
    for (let offset = 0; offset < 300; offset += 100) {
      const url = new URL("https://api.us.socrata.com/api/catalog/v1");
      url.search = new URLSearchParams({ q, only: "dataset", limit: "100", offset: String(offset) }).toString();
      const res = await fetch(url, { headers: { "user-agent": UA } }).catch(() => null);
      if (!res?.ok) break;
      const body = (await res.json()) as { results?: Record<string, any>[] };
      const results = body.results ?? [];
      for (const r of results) {
        const res = r.resource ?? {};
        const fields: string[] = res.columns_field_name ?? [];
        const types: string[] = res.columns_datatype ?? [];
        seen.set(res.id, {
          domain: r.metadata?.domain ?? "",
          dataset: res.id,
          name: res.name ?? "",
          attribution: res.attribution || r.metadata?.domain || "",
          updated: res.data_updated_at || res.updatedAt || "",
          columns: fields.map((field, i) => ({ field, type: types[i] ?? "" })),
        });
      }
      if (results.length < 100) break;
    }
  }
  return [...seen.values()];
}

async function check(entry: CatalogEntry): Promise<{ source?: SocrataSource; result: Result }> {
  const base = { domain: entry.domain, dataset: entry.dataset, name: entry.name };
  const mapped = mapColumns(entry);
  if ("reason" in mapped) return { result: { ...base, outcome: `skipped: ${mapped.reason}` } };
  const draft: SocrataSource = {
    id: sourceId(entry.domain, entry.dataset),
    label: entry.name,
    attribution: entry.attribution,
    region: "",
    domain: entry.domain,
    dataset: entry.dataset,
    box: US_BOX,
    fields: mapped.fields,
    ...(mapped.fields.date ? { activeMonths: 24 } : {}),
    ...(mapped.perInspection ? { perInspection: true } : {}),
    ...(/retail food|food store|grocery/i.test(entry.name) ? { defaultKind: "convenience" } : {}),
  };
  const started = Date.now();
  let sample;
  try {
    sample = await readGovernment(draft, {}, 45_000);
  } catch (e) {
    return { result: { ...base, outcome: `failed: ${String(e).slice(0, 80)}` } };
  }
  const ms = Date.now() - started;
  if (!sample.ok) return { result: { ...base, outcome: "unreachable", ms } };
  if (sample.places.length < 100) return { result: { ...base, outcome: `rejected: ${sample.places.length} current food places`, ms } };
  const box = trimmedBox(sample.places);
  if (!box) return { result: { ...base, outcome: "rejected: no area", ms } };
  const mid = sample.places[Math.floor(sample.places.length / 2)];
  const where = await stateAt((box[0] + box[2]) / 2, (box[1] + box[3]) / 2).catch(() => null);
  if (!where || where.otherStateMiles === 0) return { result: { ...base, outcome: "rejected: not in a US state", ms } };
  // The name search must find a place the list holds.
  const word = mid.name.split(/\s+/).find((w) => w.length >= 4) ?? mid.name;
  const named = await readGovernment({ ...draft, box }, { words: [word] }, 20_000);
  if (!named.ok || !named.places.some((p) => p.name === mid.name))
    return { result: { ...base, outcome: "rejected: name search failed", ms } };
  // The app reads small areas: that read must work and be quick. Lists too large to group per
  // place quickly are read ungrouped, latest visits first.
  const area = boxAround(mid.lat, mid.lng, 1);
  let source: SocrataSource = { ...draft, region: where.state, box };
  let t = Date.now();
  let local = await readGovernment(source, { box: area }, 20_000);
  if (source.perInspection && (!local.ok || Date.now() - t > 3000)) {
    source = { ...source, perInspection: false };
    t = Date.now();
    local = await readGovernment(source, { box: area }, 20_000);
  }
  if (!local.ok || local.places.length === 0) return { result: { ...base, outcome: "rejected: area read failed", ms } };
  if (Date.now() - t > 4000) return { result: { ...base, outcome: `rejected: area read took ${Date.now() - t} ms`, ms } };
  return { source, result: { ...base, outcome: "accepted", places: sample.places.length, ms, id: source.id } };
}

const overlap = (a: SocrataSource["box"], b: SocrataSource["box"]) => {
  const w = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const h = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const area = (x: SocrataSource["box"]) => (x[2] - x[0]) * (x[3] - x[1]);
  return (w * h) / Math.min(area(a), area(b));
};

const entries = (await catalog()).filter((e) => worthChecking(e));
console.log(`catalog: ${entries.length} lists worth checking`);
const accepted: { source: SocrataSource; places: number }[] = [];
const results: Result[] = [];
for (const entry of entries) {
  const { source, result } = await check(entry);
  results.push(result);
  console.log(`${result.outcome.padEnd(40)} ${entry.domain} ${entry.dataset} ${entry.name.slice(0, 50)}`);
  if (source) accepted.push({ source, places: result.places ?? 0 });
}
// A list that did not answer this time keeps its place from the last run.
for (const old of FOUND_SOURCES) {
  const r = results.find((x) => x.dataset === old.dataset);
  if (r?.outcome === "unreachable" && !accepted.some((a) => a.source.dataset === old.dataset))
    accepted.push({ source: old, places: 0 });
}
// Two lists from one publisher over the same area (all inspections, last inspection): keep the larger.
const kept = accepted
  .sort((a, b) => b.places - a.places)
  .filter((a, i, all) => !all.slice(0, i).some((b) => b.source.domain === a.source.domain && overlap(a.source.box, b.source.box) > 0.5));
for (const a of accepted) if (!kept.includes(a)) {
  const r = results.find((x) => x.dataset === a.source.dataset);
  if (r) r.outcome = "duplicate of a larger list from the same publisher";
}
const sources = kept.map((k) => k.source).sort((a, b) => a.region.localeCompare(b.region) || a.id.localeCompare(b.id));
const header = readFileSync(OUT, "utf8").split("export const")[0];
writeFileSync(OUT, `${header}export const FOUND_SOURCES: SocrataSource[] = ${JSON.stringify(sources, null, 2)};\n`);
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const credits = readFileSync(CREDITS, "utf8");
const listed = [...GOVERNMENT_SOURCES.filter((g) => !sources.some((s) => s.dataset === g.dataset)), ...sources]
  .map((s) => `<li>${esc(s.label)} (${esc(s.region)}): ${esc(s.attribution)}. <a href="https://${esc(s.domain)}/d/${esc(s.dataset)}">Source</a>.</li>`)
  .join("\n");
writeFileSync(CREDITS, credits.replace(/<!-- gov-sources -->[\s\S]*<!-- \/gov-sources -->/, `<!-- gov-sources -->\n${listed}\n<!-- /gov-sources -->`));
writeFileSync(REPORT, `${JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2)}\n`);
console.log(`accepted ${sources.length}: ${sources.map((s) => `${s.id} (${s.region})`).join(", ")}`);
