/**
 * Serving a chain's shared menu to one location (OC-5 "Chain intelligence";
 * CHN-02…08, DEC-029).
 *
 * The chain's official menu is researched once (chain-research.ts) and stored as
 * a version (chain-store.ts). For each location this module:
 *   1. ties the location to the chain (identity) from facts already in hand:
 *      its provider-listed website on the chain's official domain, or a stored
 *      identity; no per-location research;
 *   2. takes the state from stored facts or the address line, and the time zone
 *      from the state (single-zone states only); a missing state is looked up in
 *      the background, never on the customer's request path;
 *   3. applies each item's rule in memory (chain-rules.ts).
 *
 * Confirmed items are applicable to this location by the chain's own evidence.
 * That is not a promise of stock: an item can still be sold out. Unconfirmed
 * items stay labelled and are never counted, ranked or used for a filter.
 * Items whose daypart (e.g. breakfast) is not being served now are kept with a
 * time note and left out of fits and counts until they are served.
 */
import type { LocationIdentity } from "./chain-applicability.ts";
import {
  type ItemDecision,
  type LocationFacts,
  type UnconfirmedReason,
  distribute,
  stateCode,
  stateFromAddress,
  stateTimeZone,
} from "./chain-rules.ts";
import {
  type ChainMenu,
  currentChainMenu,
  rememberLocation,
  storedLocation,
} from "./chain-store.ts";
import { franchiseKey, onOfficialDomain } from "./chains.ts";
import type { Order } from "./order.ts";

export type ServePlace = {
  id: string;
  name: string;
  website?: string;
  detail?: string;
  lat?: number;
  lng?: number;
  miles?: number;
};

/** Shown with every official chain menu item whose store-level availability is not confirmed (DEC-040). */
export const AVAILABILITY_DISCLAIMER = "Store verified; availability may vary by location.";

/** Assumed average travel speed for the arrival estimate (an estimate, stated as such to the customer). */
export const ARRIVAL_MPH = 25;

/** Estimated arrival: straight-line miles at ARRIVAL_MPH plus two minutes; now when the distance is unknown. */
export function arrivalAt(place: ServePlace, now: number) {
  if (typeof place.miles !== "number" || !Number.isFinite(place.miles) || place.miles < 0)
    return now;
  return now + Math.round((place.miles / ARRIVAL_MPH) * 60 + 2) * 60_000;
}

export type ChainServe = {
  slug: string;
  versionId: string;
  sourceUrl: string;
  /** Confirmed items first (in menu order), then unconfirmed chain intelligence. */
  orders: Order[];
  /** Directly verified for this store (its own page, a recorded exception, or the chain's own coverage statement). */
  confirmed: number;
  /** Inferred from sampled stores (corroboration). */
  inferred: number;
  /** Shown as official chain menu items with the availability disclaimer (DEC-040): official_menu + corroborated. */
  chainMenu: number;
  unconfirmed: number;
  notOffered: number;
  reasons: Record<string, number>;
  identity: LocationIdentity | null;
  state: string | null;
};

const UNCONFIRMED_NOTE: Record<UnconfirmedReason, string> = {
  no_identity: "This store's link to the chain is not confirmed yet.",
  weak_identity: "This store's link to the chain is not confirmed yet.",
  version_expired: "The chain menu is due to be re-checked.",
  no_official_coverage: "The chain has not stated that this menu applies to every location.",
  store_menus_vary: "Not every store of this chain carries it.",
  unknown_state: "Regional item; this store's state is not confirmed yet.",
  participating: "Offered at participating locations only.",
  limited_time: "Limited-time item; availability is not confirmed.",
  capability_unknown: "Needs kitchen equipment this store may not have.",
};

export type ServeOptions = {
  now?: number;
  /** Background state lookup for a location whose state is unknown. Never awaited on the request path. */
  lookupState?: (place: ServePlace) => Promise<string | null>;
  /** Injected for tests. */
  menu?: ChainMenu | null;
};

async function defaultLookupState(place: ServePlace) {
  if (typeof place.lat !== "number" || typeof place.lng !== "number") return null;
  const { placeWhere } = await import("./source-discovery.ts");
  const where = await placeWhere(place.lat, place.lng, place.detail ?? "");
  return stateCode(where.state);
}

const lookups = ((globalThis as { __gsgStateLookups__?: Set<string> }).__gsgStateLookups__ ??=
  new Set());

function scopeText(
  menu: ChainMenu,
  decision: Extract<ItemDecision, { status: "confirmed" }>,
  ruleScope: Order["scope"] | undefined,
  itemKey: string,
) {
  if (decision.method === "location_menu") return "On this store's own official page";
  if (decision.method === "location_exception") return "Recorded for this store";
  if (decision.method === "corroborated") {
    const support = menu.version.support?.[itemKey];
    return support
      ? `Offered on all ${support.sampled} official store menus checked across ${support.stateCount} ${support.stateCount === 1 ? "state" : "states"}`
      : "Confirmed by the chain's own store pages";
  }
  if (ruleScope) return ruleScope;
  const coverage = menu.version.coverage;
  if (coverage?.kind === "states")
    return `Chain menu for ${coverage.states.join(", ")} (the chain's own statement)`;
  return "All US locations (the chain's own statement)";
}

/** The chain's shared menu decided for one location, or null when the place is not a known chain with a stored menu. */
export async function serveChainMenu(
  place: ServePlace,
  options: ServeOptions = {},
): Promise<ChainServe | null> {
  const slug = franchiseKey(place.name);
  if (!slug) return null;
  const now = options.now ?? Date.now();
  const menu = options.menu !== undefined ? options.menu : await currentChainMenu(slug, now);
  if (!menu || menu.items.length === 0) return null;

  const stored = await storedLocation(place.id, slug).catch(() => null);
  const websiteIdentity: LocationIdentity | null = onOfficialDomain(slug, place.website)
    ? "official_domain"
    : null;
  const identity: LocationIdentity | null = websiteIdentity ?? stored?.identity ?? "name_only";
  const state = stored?.state ?? stateFromAddress(place.detail);
  const timeZone = stored?.timeZone ?? stateTimeZone(state);
  const facts: LocationFacts = {
    placeId: place.id,
    identity,
    state,
    timeZone,
    capabilities: stored?.capabilities ?? null,
    capabilitiesComplete: stored?.capabilitiesComplete ?? false,
    exceptions: stored?.exceptions ?? [],
    ownMenu: stored?.ownMenu ?? null,
    dayparts: stored?.dayparts ?? null,
  };

  // Dayparts are judged at the customer's estimated arrival, in the store's local time.
  const out = distribute(menu.items, menu.version, facts, arrivalAt(place, now));

  // Remember new facts (cheap, shared by every later request for this location).
  const learned =
    (websiteIdentity && stored?.identity !== websiteIdentity) || (state && !stored?.state);
  if (learned || !stored) {
    void rememberLocation({
      placeId: place.id,
      slug,
      identity: websiteIdentity ?? stored?.identity ?? null,
      identitySourceUrl: websiteIdentity ? place.website : null,
      state,
      timeZone,
      status: out.confirmed.length > 0 ? "verified" : "unconfirmed",
      reason: Object.keys(out.reasons).join(",").slice(0, 200),
    }).catch(() => {});
  }
  if (!state && out.reasons.unknown_state && !lookups.has(place.id)) {
    lookups.add(place.id);
    const lookup = options.lookupState ?? defaultLookupState;
    void lookup(place)
      .then((found) =>
        found
          ? rememberLocation({
              placeId: place.id,
              slug,
              identity: null,
              state: found,
              timeZone: stateTimeZone(found),
              status: "unconfirmed",
            })
          : undefined,
      )
      .catch(() => {})
      .finally(() => lookups.delete(place.id));
  }

  const source = {
    name: menu.version.sourceName,
    url: menu.version.sourceUrl,
    role: "menu" as const,
    retrievedAt: menu.version.retrievedAt,
  };
  const base = (order: Order): Order => ({
    ...order,
    evidence: "OFFICIAL_CHAIN_APPLICABLE",
    identity: "official-domain",
    sourceUrl: menu.version.sourceUrl,
    retrievedAt: menu.version.retrievedAt,
    sources: [source, ...(order.sources ?? []).filter((s) => s.url !== source.url)],
  });

  const orders: Order[] = [];
  for (const { item, decision } of out.confirmed) {
    // Owner Option B (DEC-040): the official menu at a verified store is shown, with
    // authenticity (official menu) kept distinct from store availability.
    const chainMenuOnly = decision.method === "official_menu" || decision.method === "corroborated";
    orders.push({
      ...base(item.order),
      scope: chainMenuOnly
        ? `Official chain menu. ${AVAILABILITY_DISCLAIMER}`
        : scopeText(
            menu,
            decision,
            item.rule.scope.kind === "regional"
              ? `Regional item (${item.rule.scope.region})`
              : undefined,
            item.rule.itemKey,
          ),
      ...(decision.method === "location_menu" ? { identity: "official-domain" as const } : {}),
      locationCheck: "confirmed",
      availability: chainMenuOnly ? "chain_menu" : "store_confirmed",
      servedNow: decision.servedNow,
      ...(decision.timeNote ? { timeNote: decision.timeNote } : {}),
      ...(decision.priceVaries
        ? {
            priceNote: "Prices vary by location",
            priceStatus: item.order.price == null ? "unavailable" : "listed",
          }
        : {}),
    });
  }
  for (const { item, decision } of out.unconfirmed) {
    orders.push({
      ...base(item.order),
      scope: "Chain menu. Not confirmed for this store.",
      locationCheck: "unconfirmed",
      locationNote: UNCONFIRMED_NOTE[decision.reason],
    });
  }

  return {
    slug,
    versionId: menu.version.versionId,
    sourceUrl: menu.version.sourceUrl,
    orders,
    confirmed: out.confirmed.filter(
      (c) => c.decision.method !== "corroborated" && c.decision.method !== "official_menu",
    ).length,
    inferred: out.confirmed.filter((c) => c.decision.method === "corroborated").length,
    chainMenu: out.confirmed.filter(
      (c) => c.decision.method === "official_menu" || c.decision.method === "corroborated",
    ).length,
    unconfirmed: out.unconfirmed.length,
    notOffered: out.notOffered,
    reasons: out.reasons,
    identity,
    state,
  };
}
