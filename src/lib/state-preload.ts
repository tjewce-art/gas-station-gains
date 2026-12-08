import { CHAIN_NOTE, localChainOrders } from "./chains.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import { researchPlace, type MenuResearch } from "./menu-intel.ts";
import { chainsForState } from "./state-chains.ts";

export const PRELOAD_DEADLINE_MS = 15_000;

const cache = new Map<string, MenuResearch>();
const flights = new Map<string, Promise<MenuResearch>>();

function asPlace(slug: string): DiscoveredPlace {
  return {
    id: `brand:${slug}`,
    name: slug,
    miles: 0,
    lane: "quick",
    detail: "",
    lat: 0,
    lng: 0,
    kinds: ["fast_food"],
    foodService: "kitchen",
    menuSlug: slug,
    mapsUrl: "",
  };
}

export function preloadedChain(slug: string) {
  return cache.get(slug) ?? null;
}

export function chainInFlight(slug: string) {
  return flights.has(slug);
}

function ensureChain(slug: string) {
  const saved = cache.get(slug);
  if (saved) return Promise.resolve(saved);
  const pending = flights.get(slug);
  if (pending) return pending;
  const job = researchPlace(asPlace(slug))
    .then((result) => {
      cache.set(slug, result);
      return result;
    })
    .catch(() => {
      const empty: MenuResearch = {
        evidence: "INSUFFICIENT_INFORMATION",
        orders: [],
        note: "No published menu for this chain.",
      };
      cache.set(slug, empty);
      return empty;
    })
    .finally(() => flights.delete(slug));
  flights.set(slug, job);
  return job;
}

/** Starts every 10+ location chain for the state at once. Saved menus come back immediately. The rest keep loading in the background and do not block an area search. */
export function preloadState(state: string) {
  const slugs = chainsForState(state);
  for (const slug of slugs) {
    if (cache.has(slug)) continue;
    const orders = localChainOrders(slug);
    if (orders?.length) {
      cache.set(slug, { evidence: "SOURCED_SECONDARY_MENU", orders, note: CHAIN_NOTE });
      continue;
    }
    void ensureChain(slug);
  }
  const ready = slugs.filter((slug) => (cache.get(slug)?.orders.length ?? 0) > 0).length;
  const waiting = slugs.length - slugs.filter((slug) => cache.has(slug)).length;
  return { state: state.toUpperCase(), ready, waiting, total: slugs.length };
}
