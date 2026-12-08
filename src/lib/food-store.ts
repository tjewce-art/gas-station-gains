/**
 * Shared menu intelligence (register CHN-06, RES-07, FIN-04, AI-04).
 *
 * - One research job per establishment (or per chain) at a time, across
 *   instances (database lease) and within an instance (in-flight map).
 * - Chain menus are stored once under `chain:<slug>` and reused for every
 *   location and every customer.
 * - Only servable evidence is ever read back. Rows with pre-Phase-1 evidence
 *   labels are moved to gsg_menu_quarantine by migration 0003, never served.
 * - The customer never waits more than the inline budget; anything found is
 *   written as it arrives and later requests read it.
 * - The local research index (index-store, data/gsg-index.sqlite) is not read
 *   or written here: that file is quarantined (INT-14).
 */
import { publicNote } from "./copy";
import { getSql } from "./db";
import { dailyBudgetUsd, dayKey, globalResearchPerMinute, hitWindow, spentToday, takeShared } from "./durable-limits";
import type { DiscoveredPlace } from "./discovery";
import { researchPlace, type MenuResearch } from "./menu-intel";
import { isServableEvidence, type Order } from "./order";
import { recordMetric } from "./perf";

const inflight = new Map<string, Promise<MenuResearch>>();

/** Research the request may wait for before answering "still researching" (owner limit: 15 s). */
export function inlineBudgetMs() {
  const raw = Number(process.env.GSG_INLINE_RESEARCH_MS ?? "9000");
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 15_000) : 9000;
}

export function ttlMs(evidence: string) {
  if (evidence === "OFFICIAL_ESTABLISHMENT" || evidence === "OFFICIAL_CHAIN_APPLICABLE") return 14 * 24 * 60 * 60 * 1000;
  if (evidence === "SECONDARY_SOURCED") return 7 * 24 * 60 * 60 * 1000;
  if (evidence === "INDEPENDENT_EVIDENCE") return 3 * 24 * 60 * 60 * 1000;
  return 6 * 60 * 60 * 1000;
}

/** The shared key for an establishment's menu: chain menus are shared by every location. */
export function researchKey(place: Pick<DiscoveredPlace, "id" | "menuSlug">) {
  return place.menuSlug ? `chain:${place.menuSlug}` : place.id;
}

type Row = { evidence: string; note: string; source_url: string | null; orders_json: string; expires_at: string };

async function readMenu(key: string, allowStale: boolean): Promise<MenuResearch | null> {
  const sql = await getSql();
  const rows = await sql.query<Row>("select evidence, note, source_url, orders_json, expires_at from gsg_menu where place_id = $1", [key]);
  const row = rows[0];
  if (!row) return null;
  const known = isServableEvidence(row.evidence) || row.evidence === "INSUFFICIENT";
  if (!known) return null; // pre-Phase-1 label: never served
  const expired = new Date(row.expires_at).getTime() <= Date.now();
  if (!allowStale && (row.evidence === "INSUFFICIENT" || expired)) return null;
  const orders = (JSON.parse(row.orders_json) as Order[]).filter((order) => isServableEvidence(order.evidence) && order.sourceUrl);
  return {
    evidence: (orders.length ? row.evidence : "INSUFFICIENT") as MenuResearch["evidence"],
    note: row.note,
    sourceUrl: row.source_url ?? undefined,
    orders,
  };
}

/** Negative cache: a recent "nothing found" is not researched again until it expires (RES-04). */
async function recentMiss(key: string) {
  const sql = await getSql();
  const rows = await sql.query<{ evidence: string; expires_at: string }>("select evidence, expires_at from gsg_menu where place_id = $1", [key]);
  const row = rows[0];
  return Boolean(row && row.evidence === "INSUFFICIENT" && new Date(row.expires_at).getTime() > Date.now());
}

async function writeMenu(key: string, place: DiscoveredPlace, result: MenuResearch) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_place (id, name, address, lat, lng, cuisine, food_service, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, now())
     on conflict (id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng, cuisine = excluded.cuisine, food_service = excluded.food_service, updated_at = now()`,
    [key, key.startsWith("chain:") ? key.slice(6) : place.name, key.startsWith("chain:") ? "" : place.detail, place.lat, place.lng, place.cuisine ?? null, place.foodService],
  );
  const orders = result.orders.filter((order) => isServableEvidence(order.evidence) && order.sourceUrl);
  const evidence = orders.length ? result.evidence : "INSUFFICIENT";
  const expires = new Date(Date.now() + ttlMs(evidence)).toISOString();
  await sql.query(
    `insert into gsg_menu (place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version)
     values ($1, $2, $3, $4, $5, now(), $6, 1)
     on conflict (place_id) do update set evidence = excluded.evidence, note = excluded.note, source_url = excluded.source_url, orders_json = excluded.orders_json, researched_at = now(), expires_at = excluded.expires_at, version = gsg_menu.version + 1`,
    [key, evidence, result.note, result.sourceUrl ?? null, JSON.stringify(orders), expires],
  );
}

async function recordSpend(usd: number) {
  if (!(usd > 0)) return;
  const sql = await getSql();
  await sql.query(
    `insert into gsg_spend_day (day, calls, estimated_usd) values ($1, 1, $2)
     on conflict (day) do update set calls = gsg_spend_day.calls + 1, estimated_usd = gsg_spend_day.estimated_usd + $2`,
    [dayKey(), usd],
  );
}

async function claimJob(key: string) {
  const sql = await getSql();
  const rows = await sql.query<{ place_id: string }>(
    `insert into gsg_research_job (place_id, status, started_at, locked_until)
     values ($1, 'running', now(), now() + interval '60 seconds')
     on conflict (place_id) do update
       set status = 'running', started_at = now(), locked_until = now() + interval '60 seconds'
       where gsg_research_job.locked_until < now()
     returning place_id`,
    [key],
  );
  return rows.length > 0;
}

async function finishJob(key: string, status: "done" | "failed") {
  const sql = await getSql();
  await sql.query("update gsg_research_job set status = $2, locked_until = now() where place_id = $1", [key, status]);
}

/** Runs research once for this key, writing partial and final results to shared storage. */
async function researchOnce(key: string, place: DiscoveredPlace): Promise<MenuResearch> {
  if (!(await claimJob(key))) {
    return (await readMenu(key, true)) ?? { evidence: "INSUFFICIENT", orders: [], note: "Checking this menu." };
  }
  try {
    // No blanket budget check here: free research continues when the paid cap is
    // reached. Each paid call reserves its own cost first (durable-limits.ts, FIN-07).
    const started = Date.now();
    let firstAt = 0;
    const result = await researchPlace(place, async (partial) => {
      if (!firstAt && partial.orders.length) {
        firstAt = Date.now() - started;
        recordMetric("research_first_item_ms", firstAt, { chain: key.startsWith("chain:") });
      }
      await writeMenu(key, place, partial);
    });
    recordMetric("research_total_ms", Date.now() - started, { chain: key.startsWith("chain:"), items: result.orders.length });
    const saved = await readMenu(key, true);
    if (!(saved && saved.orders.length > result.orders.length)) await writeMenu(key, place, result);
    await recordSpend(result.costUsd ?? 0);
    await finishJob(key, "done");
    return result;
  } catch (error) {
    await finishJob(key, "failed");
    throw error;
  }
}

function withPending(result: MenuResearch, pending: boolean, note?: string): MenuResearch & { pending: boolean } {
  return { ...result, note: publicNote(note ?? result.note) || result.note, pending };
}

/**
 * Returns the best shared answer for this establishment.
 * Cached: immediately. Otherwise research runs (once, shared) and the request waits
 * at most the inline budget before answering "still researching".
 */
export async function kickResearch(place: DiscoveredPlace, options: { clientKey?: string } = {}): Promise<MenuResearch & { pending: boolean }> {
  const started = Date.now();
  const key = researchKey(place);
  const fresh = await readMenu(key, false);
  if (fresh) {
    recordMetric("menu_cached_ms", Date.now() - started, { hit: true, chain: key.startsWith("chain:") });
    return withPending(fresh, false);
  }
  if (await recentMiss(key)) {
    recordMetric("menu_cached_ms", Date.now() - started, { hit: true, miss: true, chain: key.startsWith("chain:") });
    return { evidence: "INSUFFICIENT", orders: [], note: "No menu tied to this restaurant was found yet.", pending: false };
  }
  let job = inflight.get(key);
  if (!job) {
    // Starting new research causes outbound requests: limit it per client and
    // globally, across instances (SEC-04). Cached reads above are never limited.
    const allowed =
      (options.clientKey === undefined || (await takeShared(options.clientKey, "research"))) &&
      (await hitWindow("global|research", globalResearchPerMinute()));
    if (!allowed) {
      const saved = await readMenu(key, true);
      if (saved && saved.orders.length) return withPending(saved, false, "Showing the saved menu. New research is busy; try again in a minute.");
      return { evidence: "INSUFFICIENT", orders: [], note: "Menu research is busy right now. Try again in a minute.", pending: false };
    }
    job = researchOnce(key, place)
      .catch(() => ({ evidence: "INSUFFICIENT" as const, orders: [], note: "Menu information currently unavailable." }))
      .finally(() => inflight.delete(key));
    inflight.set(key, job);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), inlineBudgetMs())));
  const done = await Promise.race([job, timeout]);
  clearTimeout(timer);
  recordMetric("menu_uncached_ms", Date.now() - started, { finished: Boolean(done), chain: key.startsWith("chain:") });
  if (done) {
    const saved = await readMenu(key, true);
    const best = saved && saved.orders.length >= done.orders.length ? saved : done;
    return withPending(best, false, best.orders.length ? best.note : "No menu tied to this restaurant was found yet.");
  }
  const partial = await readMenu(key, true);
  if (partial && partial.orders.length) return withPending(partial, true, "More of this menu is still being read.");
  return { evidence: "INSUFFICIENT", orders: [], note: "Still researching this menu in the background.", pending: true };
}

export function sharedResearch(place: DiscoveredPlace, options: { clientKey?: string } = {}) {
  return kickResearch(place, options);
}

export async function spendSnapshot() {
  return { day: dayKey(), estimatedUsd: await spentToday(), budgetUsd: dailyBudgetUsd() };
}
