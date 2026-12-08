import { createServerFn } from "@tanstack/react-start";
import { discover, geocodePlace, type DiscoveredPlace, type DiscoveryResult } from "./discovery";
import { sharedResearch } from "./food-store";
import { preloadState } from "./state-preload";

export type NearbyPlace = DiscoveredPlace & {
  board: string;
  guess: boolean;
};

export type NearbyResponse = Omit<DiscoveryResult, "places"> & { places: NearbyPlace[] };

function toNearby(place: DiscoveredPlace): NearbyPlace {
  return {
    ...place,
    board: place.cuisine ?? place.foodService,
    guess: !place.menuSlug,
  };
}

export async function lookupNearby(lat: number, lng: number): Promise<NearbyResponse> {
  const result = await discover(lat, lng);
  return { ...result, places: result.places.map(toNearby) };
}

export const findNearby = createServerFn({ method: "POST" })
  .validator((data: { lat: number; lng: number }) => {
    if (!data || typeof data.lat !== "number" || typeof data.lng !== "number") throw new Error("Need a location");
    if (Math.abs(data.lat) > 90 || Math.abs(data.lng) > 180) throw new Error("Need a location");
    return data;
  })
  .handler(async ({ data }) => lookupNearby(data.lat, data.lng));

export const findTown = createServerFn({ method: "POST" })
  .validator((data: { query: string }) => {
    const query = data?.query?.trim() ?? "";
    if (query.length < 3) throw new Error("Need a town or ZIP");
    return { query };
  })
  .handler(async ({ data }) => geocodePlace(data.query));

export const preloadStateMenus = createServerFn({ method: "POST" })
  .validator((data: { state?: string }) => {
    const state = (data?.state ?? "").trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(state)) throw new Error("Need a state");
    return { state };
  })
  .handler(async ({ data }) => preloadState(data.state));

export const loadPlaceMenu = createServerFn({ method: "POST" })
  .validator((data: DiscoveredPlace) => {
    if (!data?.name || typeof data.lat !== "number" || typeof data.lng !== "number") throw new Error("Need a place");
    return data;
  })
  .handler(async ({ data }) => sharedResearch(data));
