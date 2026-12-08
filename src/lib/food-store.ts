import { publicNote } from "./copy";
import { CHAIN_NOTE, franchiseKey, localChainOrders } from "./chains";
import { getSql } from "./db";
import type { DiscoveredPlace } from "./discovery";
import { researchPlace, type MenuResearch } from "./menu-intel";
import { chainInFlight, preloadedChain } from "./state-preload";

const inflight = new Map<string, Promise<MenuResearch>>();

function budgetUsd() {
  const raw = Number(process.env.GSG_DAILY_RESEARCH_BUDGET_USD ?? "10");
  return Number.isFinite(raw) && raw > 0 ? raw : 10;
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function ttlMs(evidence: string) {
  if (evidence === "VERIFIED_OFFICIAL_MENU" || evidence === "SOURCED_SECONDARY_MENU") return 14 * 24 * 60 * 60 * 1000;
  if (evidence === "EVIDENCE_SUPPORTED" || evidence === "UNCONFIRMED_USUAL_ORDER") return 2 * 24 * 60 * 60 * 1000;
  return 6 * 60 * 60 * 1000;
}

async function readMenu(placeId: string, allowStale: boolean): Promise<MenuResearch | null> {
  const sql = await getSql();
  const rows = await sql.query<{
    evidence: string;
    note: string;
    source_url: string | null;
    orders_json: string;
    expires_at: string;
  }>("select evidence, note, source_url, orders_json, expires_at from gsg_menu where place_id = $1", [placeId]);
  const row = rows[0];
  if (!row) return null;
  if (!allowStale && (row.evidence === "INSUFFICIENT_INFORMATION" || new Date(row.expires_at).getTime() <= Date.now())) return null;
  const orders = JSON.parse(row.orders_json) as { lines?: { p?: number; cal?: number }[] }[];
  const fed = orders.some((order) => order.lines?.some((line) => (line.p ?? 0) > 0 && (line.cal ?? 0) > 0));
  if (!allowStale && !fed) return null;
  return {
    evidence: row.evidence as MenuResearch["evidence"],
    note: row.note,
    sourceUrl: row.source_url ?? undefined,
    orders: orders as MenuResearch["orders"],
  };
}

async function writeMenu(place: DiscoveredPlace, result: MenuResearch) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_place (id, name, address, lat, lng, cuisine, food_service, updated_at)
     values ($1, $2, $3, $4, $5, $6, $7, now())
     on conflict (id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng, cuisine = excluded.cuisine, food_service = excluded.food_service, updated_at = now()`,
    [place.id, place.name, place.detail, place.lat, place.lng, place.cuisine ?? null, place.foodService],
  );
  const expires = new Date(Date.now() + ttlMs(result.evidence)).toISOString();
  await sql.query(
    `insert into gsg_menu (place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version)
     values ($1, $2, $3, $4, $5, now(), $6, 1)
     on conflict (place_id) do update set evidence = excluded.evidence, note = excluded.note, source_url = excluded.source_url, orders_json = excluded.orders_json, researched_at = now(), expires_at = excluded.expires_at, version = gsg_menu.version + 1`,
    [place.id, result.evidence, result.note, result.sourceUrl ?? null, JSON.stringify(result.orders), expires],
  );
  try {
    const { writeIndexed } = await import("./index-store.ts");
    writeIndexed(place, result, 0);
  } catch {
    // The durable index is optional if the file cannot be opened. The database copy still stands.
  }
}

async function spentToday() {
  const sql = await getSql();
  const rows = await sql.query<{ estimated_usd: number }>("select estimated_usd from gsg_spend_day where day = $1", [dayKey()]);
  return Number(rows[0]?.estimated_usd ?? 0);
}

async function recordSpend(usd: number) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_spend_day (day, calls, estimated_usd) values ($1, 1, $2)
     on conflict (day) do update set calls = gsg_spend_day.calls + 1, estimated_usd = gsg_spend_day.estimated_usd + $2`,
    [dayKey(), usd],
  );
}

async function claimJob(placeId: string) {
  const sql = await getSql();
  const rows = await sql.query<{ place_id: string }>(
    `insert into gsg_research_job (place_id, status, started_at, locked_until)
     values ($1, 'running', now(), now() + interval '90 seconds')
     on conflict (place_id) do update
       set status = 'running', started_at = now(), locked_until = now() + interval '90 seconds'
       where gsg_research_job.locked_until < now()
     returning place_id`,
    [placeId],
  );
  return rows.length > 0;
}

async function finishJob(placeId: string, status: "done" | "failed") {
  const sql = await getSql();
  await sql.query("update gsg_research_job set status = $2, locked_until = now() where place_id = $1", [placeId, status]);
}

function paused(stale: MenuResearch | null): MenuResearch {
  if (stale) {
    return { ...stale, note: publicNote(stale.note) || "Saved meals are still shown." };
  }
  return {
    evidence: "INSUFFICIENT_INFORMATION",
    orders: [],
    note: "Menu information currently unavailable.",
  };
}

async function researchOnce(place: DiscoveredPlace): Promise<MenuResearch> {
  const fresh = await readMenu(place.id, false);
  if (fresh) return fresh;
  const own = await claimJob(place.id);
  if (!own) {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      const ready = await readMenu(place.id, false);
      if (ready) return ready;
    }
    const stale = await readMenu(place.id, true);
    if (stale) return stale;
    return {
      evidence: "INSUFFICIENT_INFORMATION",
      orders: [],
      note: "Finding your best options.",
    };
  }
  try {
    if ((await spentToday()) >= budgetUsd()) {
      return paused(await readMenu(place.id, true));
    }
    const result = await researchPlace(place, (partial) => writeMenu(place, partial));
    const saved = await readMenu(place.id, true);
    const savedWins = saved && saved.orders.length > result.orders.length && saved.evidence !== "UNCONFIRMED_USUAL_ORDER" && saved.evidence !== "INSUFFICIENT_INFORMATION";
    if (!savedWins) await writeMenu(place, result);
    await recordSpend(result.costUsd ?? (Number(process.env.GSG_ESTIMATED_USD_PER_RESEARCH ?? "0.05") || 0.05));
    return result;
  } finally {
    await finishJob(place.id, "done");
  }
}

async function indexedMenu(placeId: string): Promise<MenuResearch | null> {
  try {
    const { readIndexed } = await import("./index-store.ts");
    return readIndexed(placeId);
  } catch {
    return null;
  }
}

function chainResult(orders: MenuResearch["orders"]): MenuResearch & { pending: boolean } {
  return {
    evidence: "SOURCED_SECONDARY_MENU",
    orders,
    note: CHAIN_NOTE,
    pending: false,
  };
}

export async function kickResearch(place: DiscoveredPlace): Promise<MenuResearch & { pending: boolean }> {
  const brand = franchiseKey(place.name) || place.menuSlug || "";
  const fixed = (localChainOrders(brand) ?? []).filter(
    (order) =>
      order.evidence === "VERIFIED_OFFICIAL_MENU" ||
      order.evidence === "SOURCED_SECONDARY_MENU" ||
      order.evidence === "EVIDENCE_SUPPORTED",
  );
  if (fixed.length) return chainResult(fixed);
  if (brand) {
    const preloaded = preloadedChain(brand);
    if (preloaded?.orders.length) return { ...preloaded, pending: false };
    if (preloaded) {
      return { ...preloaded, pending: false, note: "No published menu for this chain. It is not checked again at every store." };
    }
    if (chainInFlight(brand)) {
      return { evidence: "INSUFFICIENT_INFORMATION", orders: [], note: "Checking this chain's menu.", pending: true };
    }
  }

  const target = brand ? { ...place, id: `brand:${brand}` } : place;
  const indexed = await indexedMenu(target.id);
  if (indexed && indexed.orders.length > 0 && indexed.evidence !== "UNCONFIRMED_USUAL_ORDER" && indexed.evidence !== "INSUFFICIENT_INFORMATION") {
    return { ...indexed, pending: false };
  }
  const fresh = await readMenu(target.id, false);
  if (fresh) return { ...fresh, pending: false };
  // Recent miss: return immediately so the customer is not blocked. A chain miss is not retried at every address.
  const recentMiss = await readMenu(target.id, true);
  if (recentMiss && recentMiss.evidence === "INSUFFICIENT_INFORMATION" && recentMiss.orders.length === 0) {
    return {
      ...recentMiss,
      pending: false,
      note: brand ? "No published menu for this chain. It is not checked again at every store." : "No readable menu yet. Still checking in the background.",
    };
  }
  const saved = recentMiss;
  if (!inflight.has(target.id)) {
    const job = researchOnce(target)
      .catch(() => paused(null))
      .finally(() => inflight.delete(target.id));
    inflight.set(target.id, job);
  }
  if (saved && saved.orders.length > 0 && saved.evidence !== "UNCONFIRMED_USUAL_ORDER") {
    return { ...saved, orders: saved.orders.filter((order) => order.evidence !== "UNCONFIRMED_USUAL_ORDER"), pending: true, note: "Your saved results are ready." };
  }
  return {
    evidence: "INSUFFICIENT_INFORMATION",
    orders: [],
    note: brand ? "Checking this chain's menu once." : "Checking this restaurant's menu.",
    pending: true,
  };
}

export function sharedResearch(place: DiscoveredPlace) {
  return kickResearch(place);
}

export async function spendSnapshot() {
  return { day: dayKey(), estimatedUsd: await spentToday(), budgetUsd: budgetUsd() };
}
