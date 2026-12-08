/**
 * Proactive chain research for a state (register CHN-05, CHN-06; owner speed requirement).
 *
 * For every chain on the state's list that has a chain listing, the chain menu is
 * researched once into shared storage (`chain:<slug>`), so the first customer who
 * opens any location gets it from cache. Nothing is served from here and no
 * hand-written board is used (INT-13). The state list is an unverified static
 * list (U-17): it only decides what is warmed, never what is shown.
 */
import { chainListingIndex, type DiscoveredPlace } from "./discovery.ts";
import { kickResearch } from "./food-store.ts";
import { chainsForState } from "./state-chains.ts";

export const PRELOAD_CONCURRENCY = 6;
export const PRELOAD_DEADLINE_MS = 12_000;

function chainPlace(slug: string): DiscoveredPlace {
  return {
    id: `chain:${slug}`,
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

function listingSlug(slug: string, index: { slug: string; key: string }[]) {
  const spaced = slug.replace(/-/g, " ");
  return index.find((row) => row.slug === slug || row.key === spaced || row.key.replace(/ /g, "") === slug.replace(/-/g, ""))?.slug;
}

/** Warms shared storage for the state's chains, bounded in concurrency. */
export async function preloadState(state: string) {
  const slugs = chainsForState(state);
  const index = await chainListingIndex();
  const listed = [...new Set(slugs.map((slug) => listingSlug(slug, index)).filter((slug): slug is string => Boolean(slug)))];
  let ready = 0;
  let waiting = 0;
  const queue = [...listed];
  const stopAt = Date.now() + PRELOAD_DEADLINE_MS;
  const workers = Array.from({ length: Math.min(PRELOAD_CONCURRENCY, queue.length) }, async () => {
    while (queue.length && Date.now() < stopAt) {
      const slug = queue.shift() as string;
      try {
        const result = await kickResearch(chainPlace(slug), { mode: "preload" });
        if (result.orders.length > 0) ready += 1;
        else if (result.pending) waiting += 1;
      } catch {
        // One chain failing does not stop the others.
      }
    }
  });
  await Promise.all(workers);
  waiting += queue.length;
  return { state: state.toUpperCase(), ready, waiting, total: slugs.length, listed: listed.length };
}
