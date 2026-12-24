/**
 * Shared menu intelligence (register CHN-06, RES-07, FIN-04, AI-04).
 *
 * - One research job per establishment (or per chain) at a time, across
 *   instances (database lease) and within an instance (in-flight map).
 * - Chain menus are stored once under `chain:<slug>` and reused for every
 *   location and every customer.
 * - Only servable evidence is ever read back. Rows with pre-Phase-1 evidence
 *   labels are copied to gsg_menu_quarantine by migration 0003, never served.
 * - Meals are served only from gsg_menu_item, whose evidence rules the database
 *   enforces (evidence-store.ts, migration 0009, DEC-028).
 * - The customer never waits more than the inline budget; anything found is
 *   written as it arrives and later requests read it.
 */
import { otherStateInUrl } from "./source-state.ts";
import {
  isStorePage,
  menuCandidates,
  researchChainOfficial,
  CHAIN_EXTRACTOR_VERSION,
  researchStorePage,
} from "./chain-research";
import { serveChainMenu } from "./chain-serve";
import { currentChainMenu, openReview, storedLocation } from "./chain-store";
import { itemKeyOf, suppressedAt } from "./item-suppression";
import { franchiseKey, officialDomains } from "./chains";
import { publicNote, siteNoteFrom } from "./copy";
import { getSql } from "./db";
import { scopeFor } from "./research/engine/intel-store";
import { loadChainRegistry } from "./chain-registry";
import { locateStorePage } from "./store-directory";
import { sameSiteMenuKey } from "./place-registry";
import { itemsWithBackfill, storeItems, ttlMs } from "./evidence-store";
import { dayKey, globalResearchPerMinute, hitWindow, takeShared } from "./durable-limits";
import { foodServiceOf, type DiscoveredPlace } from "./discovery";
import { researchPlace, type MenuResearch } from "./menu-intel";
import { customerOrders, isServableEvidence } from "./order";
import { hasNutrition } from "./nutrition-status";
import { recordMetric } from "./perf";
import { qualifies } from "./rank";
import { servedMeals } from "./serve-meals";
import {
  claim,
  complete,
  enqueue,
  fail,
  heartbeat,
  queueSettings,
  queueSnapshot,
  status,
  workerId,
  type Job,
  type JobMode,
} from "./research-queue";

/** Jobs this instance is running right now, by research key. */
const inflight = new Map<string, Promise<MenuResearch>>();

/** Research the request may wait for before answering "still researching" (owner limit: 15 s). */
export function inlineBudgetMs() {
  const raw = Number(process.env.GSG_INLINE_RESEARCH_MS ?? "9000");
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 15_000) : 9000;
}

export { ttlMs };

/** The shared key for an establishment's menu: chain menus are shared by every location. */
export function researchKey(place: Pick<DiscoveredPlace, "id">) {
  return place.id;
}

type Row = {
  evidence: string;
  note: string;
  source_url: string | null;
  orders_json: string;
  expires_at: string;
  version: number;
};

async function readMenu(key: string, allowStale: boolean): Promise<MenuResearch | null> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    "select evidence, note, source_url, orders_json, expires_at, version from gsg_menu where place_id = $1",
    [key],
  );
  const row = rows[0];
  if (!row) return null;
  const known = isServableEvidence(row.evidence) || row.evidence === "INSUFFICIENT";
  if (!known) return null; // pre-Phase-1 label: never served
  const expired = new Date(row.expires_at).getTime() <= Date.now();
  if (!allowStale && (row.evidence === "INSUFFICIENT" || expired)) return null;
  // Served only from rows the database checked; older menus are checked once on first read.
  const orders = await itemsWithBackfill(key, Number(row.version) || 1, row.orders_json, {
    allowStale,
  });
  return {
    evidence: (orders.length ? row.evidence : "INSUFFICIENT") as MenuResearch["evidence"],
    note: row.note,
    sourceUrl: row.source_url ?? undefined,
    orders,
  };
}

/** A saved menu recorded under an earlier id of the same establishment (directory links, DEC-047). */
async function aliasMenu(place: DiscoveredPlace): Promise<MenuResearch | null> {
  for (const alias of place.aliases ?? []) {
    const menu = await readMenu(alias, false).catch(() => null);
    if (menu) return menu;
  }
  return null;
}

/** A fresh saved menu of another place whose own listed website is this place's website. */
async function sameSiteMenu(place: DiscoveredPlace, key: string): Promise<MenuResearch | null> {
  const other = await sameSiteMenuKey({ ...place, id: key });
  return other ? readMenu(other, false) : null;
}

/**
 * When the menu reader last learned something new (the PDF dish reader and item cards, milestone
 * "real meals"). A "nothing found" recorded before it is retried once, on customer demand only.
 */
export const READER_CHANGED_AT = Date.parse("2026-12-11T12:00:00Z");

/** Negative cache: a recent "nothing found" is not researched again until it expires (RES-04). */
async function recentMiss(key: string) {
  const sql = await getSql();
  const rows = await sql.query<{
    evidence: string;
    expires_at: string;
    researched_at: string | null;
  }>("select evidence, expires_at, researched_at from gsg_menu where place_id = $1", [key]);
  const row = rows[0];
  if (!row || row.evidence !== "INSUFFICIENT") return false;
  if (row.researched_at && new Date(row.researched_at).getTime() < READER_CHANGED_AT) return false;
  return new Date(row.expires_at).getTime() > Date.now();
}

async function writeMenu(key: string, place: DiscoveredPlace, result: MenuResearch) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_place (id, name, address, lat, lng, cuisine, food_service, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, now())
     on conflict (id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng, cuisine = excluded.cuisine, food_service = excluded.food_service, updated_at = now()`,
    [
      key,
      key.startsWith("chain:") ? key.slice(6) : place.name,
      key.startsWith("chain:") ? "" : place.detail,
      place.lat,
      place.lng,
      place.cuisine ?? null,
      place.foodService,
    ],
  );
  const orders = result.orders.filter(
    (order) => isServableEvidence(order.evidence) && order.sourceUrl,
  );
  const evidence = orders.length ? result.evidence : "INSUFFICIENT";
  const expires = new Date(Date.now() + ttlMs(evidence)).toISOString();
  const saved = await sql.query<{ version: number }>(
    `insert into gsg_menu (place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version)
     values ($1, $2, $3, $4, $5, now(), $6, 1)
     on conflict (place_id) do update set evidence = excluded.evidence, note = excluded.note, source_url = excluded.source_url, orders_json = excluded.orders_json, researched_at = now(), expires_at = excluded.expires_at, version = gsg_menu.version + 1
     returning version`,
    [key, evidence, result.note, result.sourceUrl ?? null, JSON.stringify(orders), expires],
  );
  const stored = await storeItems(key, Number(saved[0]?.version) || 1, orders);
  if (stored.rejected.length > 0)
    recordMetric("evidence_rejected", stored.rejected.length, { chain: key.startsWith("chain:") });
  if (stored.conflicts.length > 0) {
    recordMetric("evidence_conflicts", stored.conflicts.length, {
      official: stored.conflicts.some((c) => c.official),
    });
    // Only official-vs-official disagreements need a person; otherwise authority decides.
    for (const c of stored.conflicts.filter((c) => c.official).slice(0, 5)) {
      await openReview(
        "source_conflict",
        { placeId: key, itemKey: c.title.toLowerCase().slice(0, 80) },
        `${c.title}: ${c.field} ${c.kept_value} (kept, ${c.kept}) vs ${c.other_value} (${c.other})`,
        [c.kept, c.other],
      ).catch(() => undefined);
    }
  }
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

export type ResearchState = "active" | "queued" | "done" | "failed" | "none";
/**
 * What a customer receives. Unconfirmed chain items are retained in storage for
 * research, revalidation and review, but never leave the server (OC-6 §2, DEC-032):
 * `held` says only how many are waiting for verification.
 */
export type MenuAnswer = MenuResearch & { pending: boolean; research: ResearchState; held: number };

export const CHAIN_JOB_PREFIX = "chain-official:";

/** A chain's official menu is re-read when its version is within this long of expiring. */
const CHAIN_REVALIDATE_BEFORE_MS = 7 * 24 * 60 * 60 * 1000;
/** After a chain job finishes (found or not), it is not queued again for this long. */
const CHAIN_RETRY_AFTER_MS = 12 * 60 * 60 * 1000;

/**
 * Queues a background read of the chain's official menu when it has none, or when
 * the current version is close to expiring. Never waits for the read.
 */
export async function scheduleChainResearch(
  slug: string,
  place: Pick<DiscoveredPlace, "lat" | "lng" | "lane">,
  mode: JobMode = "prefetch",
  now = Date.now(),
) {
  if (officialDomains(slug).length === 0) return "no_official_domain" as const;
  const menu = await currentChainMenu(slug, now);
  // A menu read by an older reader is re-read even while fresh: the new reader may find
  // nutrition the old one missed (DEC-066, Dunkin' saved before its guide could be read).
  if (
    menu &&
    Date.parse(menu.version.expiresAt) - now > CHAIN_REVALIDATE_BEFORE_MS &&
    // Menus read by the browser-based reader carry the current version as a prefix.
    menu.version.extractorVersion.startsWith(CHAIN_EXTRACTOR_VERSION)
  )
    return "fresh" as const;
  const key = `${CHAIN_JOB_PREFIX}${slug}`;
  const sql = await getSql();
  const rows = await sql.query<{ status: string; finished_at: string | null }>(
    "select status, finished_at from gsg_research_queue where key = $1",
    [key],
  );
  const row = rows[0];
  if (row && (row.status === "queued" || row.status === "active")) return "queued" as const;
  if (row?.finished_at && now - new Date(row.finished_at).getTime() < CHAIN_RETRY_AFTER_MS)
    return "recent" as const;
  const job: DiscoveredPlace = {
    id: key,
    name: slug,
    miles: 0,
    lane: place.lane,
    detail: "",
    lat: place.lat,
    lng: place.lng,
    website: menuCandidates(slug)[0],
    kinds: [],
    foodService: "kitchen",
    mapsUrl: "",
  };
  const queued = await enqueue(key, job, mode);
  return queued === "backpressure" ? ("backpressure" as const) : ("queued" as const);
}

export const STORE_JOB_PREFIX = "chain-store:";
/** A store's official page is re-read after this long. */
const STORE_RECHECK_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Queues a background read of a store's own official page (store directory entry,
 * location menu or ordering page) when it has one and it has not been read
 * recently (OC-6 §1, DEC-031). Never waits for the read.
 */
export async function scheduleStoreResearch(
  slug: string,
  place: DiscoveredPlace,
  now = Date.now(),
  options: { force?: boolean } = {},
) {
  // Without a listed store page, the job looks for it in the chain's official store directory (DEC-038).
  if (!isStorePage(slug, place.website) && officialDomains(slug).length === 0)
    return "not_store_page" as const;
  // Store pages are matched against the chain's menu: read the chain first.
  if (!(await currentChainMenu(slug, now))) return "waiting_for_chain" as const;
  const stored = await storedLocation(place.id, slug);
  if (
    !options.force &&
    stored?.ownMenu &&
    now - Date.parse(stored.ownMenu.checkedAt) < STORE_RECHECK_MS
  )
    return "fresh" as const;
  const key = `${STORE_JOB_PREFIX}${slug}:${place.id}`;
  const sql = await getSql();
  const rows = await sql.query<{ status: string; finished_at: string | null }>(
    "select status, finished_at from gsg_research_queue where key = $1",
    [key],
  );
  const row = rows[0];
  if (row && (row.status === "queued" || row.status === "active")) return "queued" as const;
  // A forced re-check (customer report) still waits an hour after the last read.
  const recheckMs = options.force ? 60 * 60 * 1000 : STORE_RECHECK_MS;
  if (row?.finished_at && now - new Date(row.finished_at).getTime() < recheckMs)
    return "recent" as const;
  const queued = await enqueue(key, place, "prefetch");
  return queued === "backpressure" ? ("backpressure" as const) : ("queued" as const);
}

async function runStoreJob(job: Job): Promise<MenuResearch> {
  const rest = job.key.slice(STORE_JOB_PREFIX.length);
  const slug = rest.slice(0, rest.indexOf(":"));
  const started = Date.now();
  let place = job.place;
  if (!isStorePage(slug, place.website)) {
    const found = await locateStorePage(slug, place).catch((e: unknown) => ({
      url: null,
      reason: `error: ${String(e).slice(0, 80)}`,
    }));
    recordMetric("chain_store_locate_ms", Date.now() - started, {
      outcome: "method" in found ? found.method : found.reason,
    });
    // Another worker is reading this chain's directory: try again shortly (queue backoff).
    if ("reason" in found && found.reason === "directory_being_read") {
      await fail(job, new Error("directory being read"));
      return { evidence: "INSUFFICIENT", orders: [], note: "" };
    }
    if (!("method" in found)) {
      await complete(job);
      return { evidence: "INSUFFICIENT", orders: [], note: "" };
    }
    place = { ...place, website: found.url };
  }
  const outcome = await researchStorePage(slug, place);
  recordMetric("chain_store_ms", Date.now() - started, { outcome: outcome.status });
  await complete(job);
  return {
    evidence: outcome.status === "saved" ? "OFFICIAL_ESTABLISHMENT" : "INSUFFICIENT",
    orders: [],
    note: "",
  };
}

/** Background job: read the chain's official menu once and save it as a version. */
async function runChainJob(job: Job): Promise<MenuResearch> {
  const slug = job.key.slice(CHAIN_JOB_PREFIX.length);
  const started = Date.now();
  const outcome = await researchChainOfficial(slug);
  recordMetric("chain_official_ms", Date.now() - started, {
    outcome: outcome.status === "saved" ? outcome.result.outcome : outcome.status,
  });
  await complete(job);
  return {
    evidence: outcome.status === "saved" ? "OFFICIAL_CHAIN_APPLICABLE" : "INSUFFICIENT",
    orders: [],
    note: "",
  };
}

/** Runs one claimed job, keeping its lease alive, writing partial and final results to shared storage. */
async function runJob(job: Job): Promise<MenuResearch> {
  const { key, place } = job;
  const beat = setInterval(
    () => void heartbeat(job).catch(() => undefined),
    Math.max(5, queueSettings().leaseSeconds / 3) * 1000,
  );
  try {
    if (key.startsWith(CHAIN_JOB_PREFIX)) return await runChainJob(job);
    if (key.startsWith(STORE_JOB_PREFIX)) return await runStoreJob(job);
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
    recordMetric("research_total_ms", Date.now() - started, {
      chain: key.startsWith("chain:"),
      items: result.orders.length,
    });
    const saved = await readMenu(key, true);
    if (!(saved && saved.orders.length > result.orders.length)) await writeMenu(key, place, result);
    await recordSpend(result.costUsd ?? 0);
    await complete(job);
    return result;
  } catch (error) {
    await fail(job, error).catch(() => undefined);
    throw error;
  } finally {
    clearInterval(beat);
  }
}

function startRun(job: Job) {
  const run = runJob(job)
    .catch(() => ({
      evidence: "INSUFFICIENT" as const,
      orders: [],
      note: "Menu information currently unavailable.",
    }))
    .finally(() => inflight.delete(job.key));
  inflight.set(job.key, run);
  return run;
}

function answer(
  result: MenuResearch,
  pending: boolean,
  research: ResearchState,
  note?: string,
): MenuAnswer {
  const { orders: shown, held } = customerOrders(result.orders);
  return {
    ...result,
    // Every meal, new or saved, passes the same gate (serve-meals.ts): dish names only,
    // no prices, nutrition published or estimated again by the current estimator.
    orders: servedMeals(shown),
    note: publicNote(note ?? result.note) || note || result.note,
    pending,
    research,
    held,
  };
}

const EMPTY: MenuResearch = { evidence: "INSUFFICIENT", orders: [], note: "" };

const MISS_NOTE = "No menu tied to this restaurant was found yet.";
/** Scopes GSG's research engine records for this place: its chain and its own website. */
export function siteScopesFor(place: Pick<DiscoveredPlace, "name" | "website">): string[] {
  const scopes: string[] = [];
  const chainSlug = franchiseKey(place.name);
  if (chainSlug) scopes.push(scopeFor({ chainSlug }));
  if (place.website) {
    try {
      scopes.push(scopeFor({ site: place.website }));
    } catch {
      // Not a URL: nothing recorded for it.
    }
  }
  return scopes;
}

/**
 * What GSG found when it last checked this place's website (DEC-050): for example Jersey
 * Mike's site disallows automated readers in robots.txt, and GSG respects that. Read-only.
 */
export async function siteCheckNote(place: DiscoveredPlace): Promise<string | null> {
  const scopes = siteScopesFor(place);
  if (scopes.length === 0) return null;
  try {
    const sql = await getSql();
    const rows = await sql.query<{ failure: string | null }>(
      "select failure from gsg_site_research where scope = any($1) and failure is not null",
      [scopes],
    );
    return siteNoteFrom(rows.map((r) => r.failure));
  } catch {
    return null;
  }
}

async function missNote(place: DiscoveredPlace) {
  return (await siteCheckNote(place)) ?? MISS_NOTE;
}

export const FUEL_ONLY_NOTE =
  "Fuel stop without a listed kitchen. GSG does not look for a menu here.";
export const NO_WEBSITE_NOTE =
  "No website is listed for this place, so GSG has nothing to read yet.";

/**
 * Places within `miles` of a point that the saved library knows something about: a saved menu
 * or a recorded miss, or a recognized chain. Stored place records only; reads nothing else.
 */
export async function libraryNear(lat: number, lng: number, miles: number, limit = 120) {
  const sql = await getSql();
  const dLat = miles / 69;
  const dLng = miles / (69 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const rows = await sql.query<{ place_json: string }>(
    `select p.place_json from gsg_place p
      where p.place_json is not null and p.lat between $1 and $2 and p.lng between $3 and $4
        and (exists (select 1 from gsg_menu m where m.place_id = p.id)
             or (p.place_json::jsonb ->> 'chainSlug') is not null)
      limit $5`,
    [lat - dLat, lat + dLat, lng - dLng, lng + dLng, limit],
  );
  return rows.map((row) => JSON.parse(row.place_json) as DiscoveredPlace);
}

/** What the customer is told is always true of the queue at that moment (owner Phase 1 review §5). */
async function honestAnswer(key: string): Promise<MenuAnswer> {
  const now = await status(key);
  const saved = await readMenu(key, true);
  const found = saved && saved.orders.length ? saved : null;
  if (now === "active")
    return answer(
      found ?? EMPTY,
      true,
      "active",
      found ? "More of this menu is still being read." : "Reading this menu now.",
    );
  if (now === "queued")
    return answer(
      found ?? EMPTY,
      true,
      "queued",
      found
        ? "Showing what is saved. More research is queued."
        : "Queued for research. Meals appear here when it finishes.",
    );
  if (now === "failed")
    return answer(
      found ?? EMPTY,
      false,
      "failed",
      found ? found.note : "This menu could not be read. It will be tried again later.",
    );
  if (found) return answer(found, false, now);
  return answer(
    EMPTY,
    false,
    now,
    now === "done"
      ? "No menu tied to this restaurant was found yet."
      : "Menu information currently unavailable.",
  );
}

/**
 * The chain's official menu as served at this location (DEC-029, DEC-040), or null when the chain
 * has no menu yet. Reads only; `revalidate` queues the customer-requested store re-check.
 */
function mealCount(place: DiscoveredPlace, orders: MenuAnswer["orders"]) {
  const lane = place.lane === "quick" ? "quick" : "lunch";
  return orders.filter((order) => qualifies(order, lane)).length;
}

/**
 * The chain's menu answers for a chain location, unless the location's own saved menu offers more
 * meals that qualify: a chain menu read from headings or packaged products must not hide a store
 * menu with real meals (pilot finding, DEC-053).
 */
function preferMeals(place: DiscoveredPlace, chain: MenuAnswer, own: MenuResearch | null | undefined) {
  if (!own?.orders.length) return chain;
  const ownAnswer = answer(own, false, "done");
  return mealCount(place, ownAnswer.orders) > mealCount(place, chain.orders) ? ownAnswer : chain;
}

async function servedChainAnswer(
  place: DiscoveredPlace,
  chainSlug: string,
  revalidate: boolean,
): Promise<MenuAnswer | null> {
  const [served, hidden] = await Promise.all([
    serveChainMenu(place).catch(() => null),
    suppressedAt(place.id).catch(() => null),
  ]);
  if (served && hidden?.keys.size)
    served.orders = served.orders.filter((o) => !hidden.keys.has(itemKeyOf(o.title)));
  // A customer report asked for this store to be re-checked (DEC-040).
  if (revalidate && hidden?.revalidate)
    void scheduleStoreResearch(chainSlug, place, Date.now(), { force: true }).catch(
      () => undefined,
    );
  if (!served || served.orders.length === 0) return null;
  const host = new URL(served.sourceUrl).hostname.replace(/^www\./, "");
  const note =
    served.confirmed > 0 && served.chainMenu === 0
      ? `From ${host}, the chain's own menu. The chain's evidence covers this store; items can still sell out.`
      : served.confirmed + served.chainMenu > 0
        ? `From ${host}, the chain's official menu. Availability varies by location; report an item this store doesn't have.`
        : "Chain menu found. Checking that this location carries it.";
  return answer(
    {
      evidence: "OFFICIAL_CHAIN_APPLICABLE",
      orders: served.orders,
      note,
      sourceUrl: served.sourceUrl,
    },
    false,
    "done",
    note,
  );
}

/** A saved menu for this establishment (its own, an earlier id's, or a same-menu-page reuse). Reads only. */
async function savedMenuFor(place: DiscoveredPlace, key: string) {
  const [own, hidden] = await Promise.all([
    readMenu(key, false),
    suppressedAt(place.id).catch(() => null),
  ]);
  const fresh =
    own ?? (await aliasMenu(place)) ?? (await sameSiteMenu(place, key).catch(() => null));
  if (fresh && hidden?.keys.size)
    fresh.orders = fresh.orders.filter((o) => !hidden.keys.has(itemKeyOf(o.title)));
  // Items saved from another state's branch page are not served (Cycle 3A). The state is looked
  // up only when a source URL names some state at all; nothing stored is changed.
  if (fresh?.orders.some((o) => otherStateInUrl(o.sourceUrl, "-"))) {
    const where = await import("./discovery.ts")
      .then((discovery) => discovery.stateAt(place.lat, place.lng))
      .catch(() => null);
    if (where?.state) {
      fresh.orders = fresh.orders.filter((o) => !otherStateInUrl(o.sourceUrl, where.state));
      if (fresh.orders.length === 0) return { fresh: null, hidden };
    }
  }
  return { fresh, hidden };
}

/**
 * What GSG already knows about a place, without starting research or queueing anything
 * (Cycle 3A): a saved or served menu, a recent "nothing found", or research already under way.
 * Null when the place has never been researched.
 */
export async function peekMenu(place: DiscoveredPlace): Promise<MenuAnswer | null> {
  const key = researchKey(place);
  const chainSlug = franchiseKey(place.name);
  if (chainSlug && officialDomains(chainSlug).length > 0) {
    const served = await servedChainAnswer(place, chainSlug, false);
    if (served) return preferMeals(place, served, (await savedMenuFor(place, key)).fresh);
  }
  const { fresh } = await savedMenuFor(place, key);
  if (fresh) return answer(fresh, false, "done");
  if (await recentMiss(key)) return answer(EMPTY, false, "done", await missNote(place));
  const now = await status(key);
  if (now === "active" || now === "queued") return honestAnswer(key);
  // Never researched as a place, but its website (or its chain's) was checked and refused or
  // gave nothing: say so in the list rather than "not checked yet" (DEC-050).
  const site = await siteCheckNote(place);
  if (site) return answer(EMPTY, false, "done", site);
  return null;
}

/**
 * Returns the best shared answer for this establishment.
 * Cached: immediately. Otherwise the job is queued durably (once, shared across
 * servers) and, when a global worker slot is free, run here for at most the
 * inline budget. Whatever happens, the reply states the real job status.
 */
export async function kickResearch(
  place: DiscoveredPlace,
  options: { clientKey?: string; mode?: JobMode } = {},
): Promise<MenuAnswer> {
  const started = Date.now();
  const key = researchKey(place);
  const mode = options.mode ?? "open";

  // Chains: the chain's official menu, researched once and decided for this
  // location in memory (DEC-029). No per-location research.
  const chainSlug = franchiseKey(place.name);
  if (chainSlug && officialDomains(chainSlug).length > 0) {
    void scheduleChainResearch(chainSlug, place)
      .then(() => scheduleStoreResearch(chainSlug, place))
      .catch(() => undefined);
    let served = await servedChainAnswer(place, chainSlug, true);
    // A saved chain menu without any nutrition (read before a reader fix, as Dunkin' was) is
    // re-read now when a customer opens the store: queued jobs wait for a background drain that
    // a deployment may not run (DEC-067). The old menu is still served if the re-read is slow.
    if (served && mode === "open" && !hasNutrition(served.orders)) {
      const fresher = await researchChainInline(chainSlug, place, started).catch(() => null);
      if (fresher && hasNutrition(fresher.orders)) served = fresher;
    }
    if (served) {
      recordMetric("menu_chain_served_ms", Date.now() - started, { chain: true });
      return preferMeals(place, served, (await savedMenuFor(place, key)).fresh);
    }
    // A customer opened a chain store whose official menu was never read: read it now, within
    // the same inline wait as any other place (DEC-052). Queued chain jobs otherwise waited for
    // a background drain the beta does not run.
    if (mode === "open") {
      const researched = await researchChainInline(chainSlug, place, started);
      if (researched) return researched;
    }
  }

  // Another location that lists the same website already has a fresh menu from it: the same
  // site would give the same result, so it is reused instead of researched again (DEC-045).
  const { fresh, hidden: hiddenHere } = await savedMenuFor(place, key);
  // A customer report asked for a re-check: queue a fresh read in the background (DEC-040).
  if (fresh && hiddenHere?.revalidate) void enqueue(key, place, "prefetch").catch(() => undefined);
  if (fresh) {
    recordMetric("menu_cached_ms", Date.now() - started, {
      hit: true,
      chain: key.startsWith("chain:"),
    });
    return answer(fresh, false, "done");
  }
  if (await recentMiss(key)) {
    recordMetric("menu_cached_ms", Date.now() - started, {
      hit: true,
      miss: true,
      chain: key.startsWith("chain:"),
    });
    return answer(EMPTY, false, "done", await missNote(place));
  }
  // Fuel-only stops are never researched for a menu; the classification is recomputed from the
  // place's kinds and name, so records stored under the earlier rule are corrected (milestone
  // "real meals", 2026-12-11). Recognized chains were handled above.
  // Chain locations included (DEC-052): a chain's own menu was tried above and is shown whenever
  // it applies to this location; a fuel-only location is never researched on its own.
  // A place someone searched for by name is read even when its map type is a bar or club (DEC-079).
  if (foodServiceOf(place) === "none" && place.foundBy !== "search")
    return answer(EMPTY, false, "none", FUEL_ONLY_NOTE);
  // A place with no listed website has no source GSG may read; only an explicit open tries
  // the brand and verified-domain lookups (DEC-043).
  if (!chainSlug && !place.website && mode === "prefetch")
    return answer(EMPTY, false, "none", NO_WEBSITE_NOTE);
  let run = inflight.get(key);
  if (!run) {
    const current = await status(key);
    if (current !== "active" && current !== "queued") {
      // A new job causes outbound requests: limit new jobs per client and globally,
      // across instances (SEC-04). Demand for an existing job is never refused.
      const allowed =
        (options.clientKey === undefined || (await takeShared(options.clientKey, "research"))) &&
        (await hitWindow("global|research", globalResearchPerMinute()));
      if (!allowed) {
        const saved = await readMenu(key, true);
        if (saved && saved.orders.length)
          return answer(
            saved,
            false,
            "none",
            "Showing the saved menu. New research is busy; try again in a minute.",
          );
        return answer(
          EMPTY,
          false,
          "none",
          "Menu research is busy right now. Try again in a minute.",
        );
      }
    }
    const queued = await enqueue(key, place, mode);
    if (queued === "backpressure")
      return answer(
        (await readMenu(key, true)) ?? EMPTY,
        false,
        "none",
        "Menu research is busy right now. Try again in a minute.",
      );
    if (queued === "queued") {
      const job = await claim(workerId(), key);
      if (job) run = startRun(job);
    }
  }
  if (run) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>(
      // One wait per open: time spent on the chain's menu above counts against it.
      (resolve) =>
        (timer = setTimeout(
          () => resolve(null),
          Math.max(1000, inlineBudgetMs() - (Date.now() - started)),
        )),
    );
    const done = await Promise.race([run, timeout]);
    clearTimeout(timer);
    recordMetric("menu_uncached_ms", Date.now() - started, {
      finished: Boolean(done),
      chain: key.startsWith("chain:"),
    });
    if (done) {
      const saved = await readMenu(key, true);
      const best = saved && saved.orders.length >= done.orders.length ? saved : done;
      return answer(best, false, "done", best.orders.length ? best.note : await missNote(place));
    }
  }
  return honestAnswer(key);
}

/**
 * Runs the chain's official-menu job inside the customer's wait (bounded by inlineBudgetMs) and
 * returns the chain answer for this location when it is ready. A job already running elsewhere
 * is awaited; a job that recently finished is not repeated (CHAIN_RETRY_AFTER_MS).
 */
async function researchChainInline(slug: string, place: DiscoveredPlace, started: number) {
  const key = `${CHAIN_JOB_PREFIX}${slug}`;
  let run = inflight.get(key);
  if (!run) {
    const scheduled = await scheduleChainResearch(slug, place, "open").catch(() => "failed");
    if (scheduled !== "queued") return null;
    const job = await claim(workerId(), key);
    if (!job) return null;
    run = startRun(job);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>(
    (resolve) =>
      (timer = setTimeout(
        () => resolve(null),
        Math.max(0, inlineBudgetMs() - (Date.now() - started)),
      )),
  );
  const done = await Promise.race([run, timeout]);
  clearTimeout(timer);
  recordMetric("menu_chain_research_ms", Date.now() - started, {
    finished: Boolean(done),
    chain: true,
  });
  if (!done) return null;
  return servedChainAnswer(place, slug, false);
}

/**
 * Background worker loop: claims ready jobs by priority and runs them until the
 * time budget is spent. Used by the drain endpoint and by long-running workers.
 * A job still running when the budget ends keeps its lease; if this process is
 * stopped, the lease expires and another worker resumes the job.
 */
export async function drainQueue(options: { budgetMs: number; maxJobs?: number; owner?: string }) {
  await loadChainRegistry();
  const owner = options.owner ?? workerId();
  const stopAt = Date.now() + options.budgetMs;
  let ran = 0;
  let empty = 0;
  while (Date.now() < stopAt - 2000 && ran < (options.maxJobs ?? 50)) {
    const job = await claim(owner);
    if (!job) break;
    ran += 1;
    const run = startRun(job);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>(
      (resolve) => (timer = setTimeout(() => resolve(null), Math.max(0, stopAt - Date.now()))),
    );
    const done = await Promise.race([run, timeout]);
    clearTimeout(timer);
    if (!done) break;
    if (!done.orders.length) empty += 1;
  }
  return { ran, empty, snapshot: await queueSnapshot() };
}

export function sharedResearch(
  place: DiscoveredPlace,
  options: { clientKey?: string; mode?: JobMode } = {},
) {
  return kickResearch(place, options);
}
