/**
 * Which listed places to research first (Cycle 3A).
 *
 * Research time is limited, so the places most likely to produce real meals go first:
 * a kitchen with its own website, then chains (their official menu or store page), then
 * shops with a website. Fuel-only stations and places without a website are never researched
 * for a menu. Distance breaks ties. Nothing is excluded from the list itself: a lower
 * priority only means later.
 */
import type { DiscoveredPlace } from "./discovery.ts";

type Candidate = Pick<
  DiscoveredPlace,
  "id" | "lane" | "miles" | "foodService" | "website" | "chainSlug"
>;

/**
 * Lower is earlier; null means no menu research for this place. A recognized chain (including
 * gas-station and convenience chains such as Speedway or QuickChek) is looked up in the chain
 * library whatever its category; a fuel-only stop is never researched; a place with no website
 * has nothing GSG may read, so it is not researched either (its status says so).
 */
export function researchPriority(place: Candidate): number | null {
  if (place.chainSlug) return 1;
  if (place.foodService === "none") return null;
  if (!place.website) return null;
  return place.foodService === "kitchen" ? 0 : place.foodService === "limited" ? 2 : 3;
}

/** The selected lane's places to research, best first, skipping those already known or under way. */
export function prefetchOrder<T extends Candidate>(
  places: T[],
  lane: "quick" | "lunch",
  skip: (id: string) => boolean,
  max: number,
): T[] {
  return places
    .filter((place) => place.lane === lane && !skip(place.id))
    .map((place) => ({ place, rank: researchPriority(place) }))
    .filter((row): row is { place: T; rank: number } => row.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.place.miles - b.place.miles)
    .slice(0, max)
    .map((row) => row.place);
}
