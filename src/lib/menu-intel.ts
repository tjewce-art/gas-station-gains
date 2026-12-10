/**
 * Menu research coordinator for one establishment.
 *
 * Phase 1 rules (register INT-*, EVD-*, AI-02):
 * - Only evidenced items are returned. No cuisine templates, no hand-written
 *   boards, no model-written menus. The removed template code is preserved in
 *   archive/legacy-code/menu-intel.pre-phase1.ts.
 * - Chain menus come only from the chain's own official sources (chain-serve,
 *   Option B). The third-party chain listing (healthyfastfood.org) was disabled
 *   on 2026-12-09: its usage permission could not be established (DEC-044).
 *   Missing nutrients stay unknown, never zero (NUT-03).
 * - No AI calls happen here or anywhere in the customer path.
 * - Research stops blocking after 15 s; anything found is published as it arrives.
 */
import type { DiscoveredPlace } from "./discovery.ts";
import { researchStaged } from "./menu-stages.ts";
import { withNutrition } from "./nutrition.ts";
import { type Evidence, type Order, isServableEvidence } from "./order.ts";
import { gsgScore } from "./rank.ts";
import { beginTrace, mark } from "./research-trace.ts";
import { otherStateInUrl } from "./source-state.ts";
import { tagOrders } from "./tags.ts";

/** Hard stop for one research pass: the ~15 s maximum initial window (SPD). */
const RESEARCH_TIME_LIMIT_MS = 15_000;

export type MenuResearch = {
  evidence: Evidence;
  orders: Order[];
  note: string;
  sourceUrl?: string;
  costUsd?: number;
};

function rankOrders(orders: Order[], lane: "quick" | "lunch") {
  return orders
    .map((order) => ({ order, score: gsgScore(order, lane) }))
    .sort((a, b) => b.score - a.score)
    .map((row) => row.order);
}

/** Final gate before anything leaves research: servable evidence with a source only; nutrition estimated after the item is established. */
export function finish(result: MenuResearch): MenuResearch {
  const orders = result.orders.filter(
    (order) => isServableEvidence(order.evidence) && Boolean(order.sourceUrl),
  );
  return {
    ...result,
    evidence:
      orders.length > 0 && isServableEvidence(result.evidence) ? result.evidence : "INSUFFICIENT",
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

  // The place's state, for refusing another state's branch menu (Cycle 3A).
  let state: Promise<string | undefined> | undefined;
  const placeState = () =>
    (state ??= import("./discovery.ts")
      .then((discovery) => discovery.stateAt(place.lat, place.lng))
      .then((where) => where?.state)
      .catch(() => undefined));

  const take = async (branch: string, incoming: MenuResearch | null) => {
    mark(place.id, branch, incoming?.orders.length ? "done" : "empty");
    if (!incoming || incoming.orders.length === 0) return;
    const own = await placeState();
    const elsewhere = otherStateInUrl(incoming.sourceUrl, own);
    if (elsewhere) {
      mark(
        place.id,
        branch,
        "other-state",
        `${elsewhere}: ${incoming.sourceUrl ?? ""}`.slice(0, 160),
      );
      return;
    }
    const real = incoming.orders.filter(
      (order) => isServableEvidence(order.evidence) && !otherStateInUrl(order.sourceUrl, own),
    );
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
    if (onPartial)
      await onPartial(finish({ evidence, orders: rankOrders(orders, lane), note, sourceUrl }));
  };

  mark(place.id, "staged", "start");
  const work = researchStaged(
    place,
    (result, branch) => take(branch, result),
    (branch) => mark(place.id, branch, "start"),
  )
    .then((result) => {
      for (const step of result.log ?? [])
        mark(place.id, step.stage, step.ok ? "ok" : "failed", step.detail.slice(0, 160));
    })
    .catch(() => mark(place.id, "staged", "failed"));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    work,
    new Promise((resolve) => (timer = setTimeout(resolve, RESEARCH_TIME_LIMIT_MS))),
  ]);
  clearTimeout(timer);

  if (orders.length === 0) {
    evidence = "INSUFFICIENT";
    note = "No menu tied to this restaurant was found yet.";
    mark(place.id, "fallback", "withheld");
  }
  mark(place.id, "orchestrator", "finished", `${Date.now() - started}ms`);
  return finish({ evidence, orders: rankOrders(orders, lane), note, sourceUrl, costUsd: 0 });
}
