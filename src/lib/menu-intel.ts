/**
 * Menu research coordinator for one establishment.
 *
 * Phase 1 rules (register INT-*, EVD-*, AI-02):
 * - Only evidenced items are returned. No cuisine templates, no hand-written
 *   boards, no model-written menus. The removed template code is preserved in
 *   archive/legacy-code/menu-intel.pre-phase1.ts.
 * - Chain menus come from the chain listing at healthyfastfood.org. That is a
 *   third-party listing: SECONDARY_SOURCED, scoped "national, not confirmed for
 *   this store" (CHN-08). Missing nutrients stay unknown, never zero (NUT-03).
 * - No AI calls happen here or anywhere in the customer path.
 * - Research stops blocking after 15 s; anything found is published as it arrives.
 */
import type { DiscoveredPlace } from "./discovery.ts";
import { CHAIN_SCOPE_NOTE } from "./chains.ts";
import { isPrimaryMeal } from "./classify.ts";
import { researchStaged } from "./menu-stages.ts";
import { withNutrition } from "./nutrition.ts";
import { type Evidence, type NutrientKey, type Order, isServableEvidence } from "./order.ts";
import { gsgScore } from "./rank.ts";
import { classifyMenu, RESEARCH_TIME_LIMIT_MS } from "./research/loop.ts";
import { beginTrace, mark } from "./research-trace.ts";
import { safeFetchJson } from "./safe-fetch.ts";
import { tagOrders } from "./tags.ts";

/** @deprecated Kept as an alias while callers migrate. Same values as Evidence. */
export type MenuEvidence = Evidence;

export type MenuResearch = {
  evidence: Evidence;
  orders: Order[];
  note: string;
  sourceUrl?: string;
  costUsd?: number;
};

type ChainItem = {
  name?: string;
  category?: string;
  parent_category?: string;
  serving_size?: string;
  calories?: number | string | null;
  protein?: number | string | null;
  carbs?: number | string | null;
  fat?: number | string | null;
  fiber?: number | string | null;
};

function numberOrNull(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const CHAIN_SOURCE = "https://healthyfastfood.org";

/** Turns a chain listing into orders. Protein and calories must be published; other gaps stay unknown. */
export function chainOrders(items: ChainItem[], slug: string, retrievedAt = new Date().toISOString()): Order[] {
  const skip = /beverage|drink|coffee|tea|dessert|sauce|condiment|frosty|cookie|brownie/i;
  const out: Order[] = [];
  for (const item of items) {
    const name = item.name?.trim() ?? "";
    const protein = numberOrNull(item.protein);
    const calories = numberOrNull(item.calories);
    const group = `${item.parent_category ?? ""} ${item.category ?? ""}`;
    if (!name || protein == null || calories == null || protein < 20) continue;
    if (calories < 150 || calories > 980) continue;
    if (skip.test(group) && protein < 28) continue;
    const carbs = numberOrNull(item.carbs);
    const fat = numberOrNull(item.fat);
    const fiber = numberOrNull(item.fiber);
    const unknown: NutrientKey[] = [];
    if (carbs == null) unknown.push("c");
    if (fat == null) unknown.push("f");
    if (fiber == null) unknown.push("fiber");
    out.push({
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60),
      intent: "hungry",
      title: name,
      minutes: "",
      lines: [
        {
          name,
          detail: [item.serving_size, item.category].filter(Boolean).join(" · "),
          cal: calories,
          p: protein,
          c: carbs ?? 0,
          f: fat ?? 0,
          fiber: fiber ?? 0,
          basis: "menu",
          ...(unknown.length ? { unknown } : {}),
        },
      ],
      price: null,
      priceStatus: "unavailable",
      note: `From a third-party listing of this chain's national menu. ${CHAIN_SCOPE_NOTE}`,
      evidence: "SECONDARY_SOURCED",
      identity: "chain-listing",
      scope: CHAIN_SCOPE_NOTE,
      sourceUrl: `${CHAIN_SOURCE}/api/v1/menus/${slug}`,
      retrievedAt,
      nutritionStatus: "published",
      nutritionLabel: "Published nutrition",
      extractorVersion: "listing/1",
    });
  }
  return out.sort((a, b) => a.lines[0].cal / a.lines[0].p - b.lines[0].cal / b.lines[0].p).slice(0, 15);
}

const chainMem = new Map<string, { at: number; result: MenuResearch }>();
const chainFlight = new Map<string, Promise<MenuResearch | null>>();
const CHAIN_MEMORY_MS = 6 * 60 * 60 * 1000;

/** One chain listing per slug per instance, deduplicated while in flight. Durable sharing is food-store's job. */
export async function chainMenu(slug: string): Promise<MenuResearch | null> {
  const safe = slug.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!safe) return null;
  const cached = chainMem.get(safe);
  if (cached && Date.now() - cached.at < CHAIN_MEMORY_MS) return cached.result;
  const pending = chainFlight.get(safe);
  if (pending) return pending;
  const job = loadChainMenu(safe).finally(() => chainFlight.delete(safe));
  chainFlight.set(safe, job);
  return job;
}

async function loadChainMenu(safe: string): Promise<MenuResearch | null> {
  const { ok, data } = await safeFetchJson<{ items?: ChainItem[] }>(`${CHAIN_SOURCE}/api/v1/menus/${safe}`, { timeoutMs: 8000 });
  if (!ok || !data) return null;
  const orders = chainOrders(data.items ?? [], safe);
  if (orders.length === 0) return null;
  const result: MenuResearch = {
    evidence: "SECONDARY_SOURCED",
    orders,
    note: CHAIN_SCOPE_NOTE,
    sourceUrl: `${CHAIN_SOURCE}/api/v1/menus/${safe}`,
  };
  chainMem.set(safe, { at: Date.now(), result });
  return result;
}

function rankOrders(orders: Order[], lane: "quick" | "lunch") {
  return orders
    .map((order) => ({ order, score: gsgScore(order, lane) }))
    .sort((a, b) => b.score - a.score)
    .map((row) => row.order);
}

/** Final gate before anything leaves research: servable evidence with a source only; nutrition estimated after the item is established. */
export function finish(result: MenuResearch): MenuResearch {
  const orders = result.orders.filter((order) => isServableEvidence(order.evidence) && Boolean(order.sourceUrl));
  return {
    ...result,
    evidence: orders.length > 0 && isServableEvidence(result.evidence) ? result.evidence : "INSUFFICIENT",
    orders: tagOrders(orders.map((order) => withNutrition(order))),
  };
}

export async function researchPlace(
  place: DiscoveredPlace,
  onPartial?: (result: MenuResearch) => Promise<void> | void,
): Promise<MenuResearch> {
  const started = Date.now();
  beginTrace(place.id, place.name);
  const lane = place.lane === "quick" ? "quick" : "lunch";
  let evidence: Evidence = "INSUFFICIENT";
  const orders: Order[] = [];
  let note = "";
  let sourceUrl: string | undefined;

  const take = async (branch: string, incoming: MenuResearch | null) => {
    mark(place.id, branch, incoming?.orders.length ? "done" : "empty");
    if (!incoming || incoming.orders.length === 0) return;
    const real = incoming.orders.filter((order) => isServableEvidence(order.evidence));
    if (real.length === 0) return;
    if (orders.length === 0) {
      evidence = incoming.evidence;
      note = incoming.note;
      sourceUrl = incoming.sourceUrl;
    }
    const seen = new Set(orders.map((order) => order.title.trim().toLowerCase()));
    for (const order of real) {
      const key = order.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      orders.push(order);
    }
    mark(place.id, branch, "first-ready", orders[0]?.title ?? "");
    if (onPartial) await onPartial(finish({ evidence, orders: rankOrders(orders, lane), note, sourceUrl }));
  };

  let work: Promise<unknown>;
  if (place.menuSlug) {
    mark(place.id, "chain", "start");
    work = chainMenu(place.menuSlug)
      .then((chain) => take("chain", chain))
      .catch(() => mark(place.id, "chain", "failed"));
  } else {
    mark(place.id, "staged", "start");
    work = researchStaged(
      place,
      (result, branch) => take(branch, result),
      (branch) => mark(place.id, branch, "start"),
    )
      .then((result) => {
        for (const step of result.log ?? []) mark(place.id, step.stage, step.ok ? "ok" : "failed", step.detail.slice(0, 160));
      })
      .catch(() => mark(place.id, "staged", "failed"));
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([work, new Promise((resolve) => (timer = setTimeout(resolve, RESEARCH_TIME_LIMIT_MS)))]);
  clearTimeout(timer);

  if (orders.length === 0) {
    evidence = "INSUFFICIENT";
    note = "No menu tied to this restaurant was found yet.";
    mark(place.id, "fallback", "withheld");
  }
  mark(place.id, "orchestrator", "finished", `${Date.now() - started}ms`);
  void classifyMenu(orders.filter((order) => isPrimaryMeal(order.title)).length, evidence);
  return finish({ evidence, orders: rankOrders(orders, lane), note, sourceUrl, costUsd: 0 });
}
