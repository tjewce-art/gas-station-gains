import { createServerFn } from "@tanstack/react-start";
import { discover, geocodePlace, type DiscoveredPlace, type DiscoveryResult } from "./discovery";
import { peekMenu, sharedResearch, type MenuAnswer } from "./food-store";
import { recordMetric } from "./perf";
import {
  knownPlacesNear,
  PLACE_ID_PATTERN,
  rememberPlaces,
  resolvePlace,
  type PlaceRef,
} from "./place-registry";

export type NearbyPlace = DiscoveredPlace & {
  board: string;
  guess: boolean;
};

export type NearbyResponse = Omit<DiscoveryResult, "places"> & {
  places: NearbyPlace[];
  ms?: number;
};

function toNearby(place: DiscoveredPlace): NearbyPlace {
  return {
    ...place,
    board: place.cuisine ?? place.foodService,
    guess: !place.chainSlug,
  };
}

async function guard(action: string) {
  const { guard: check, clientKey } = await import("./request-guard.server");
  await check(action);
  return clientKey();
}

export async function lookupNearby(lat: number, lng: number): Promise<NearbyResponse> {
  const started = Date.now();
  let result = await discover(lat, lng);
  let live = true;
  if (result.places.length === 0 && result.error) {
    // The live map search failed: places GSG already found around this same point, said plainly.
    const known = await knownPlacesNear(lat, lng);
    if (known.length > 0) {
      live = false;
      result = {
        places: known,
        provider: result.provider,
        error:
          "The live map search did not answer. Showing places GSG found near this point earlier; some may have changed.",
      };
    }
  }
  // Known places keep their original "seen" date: they are not re-recorded as fresh.
  if (live) await rememberPlaces(result.places);
  else await rememberPlaces(result.places, false);
  const ms = Date.now() - started;
  recordMetric("discovery_ms", ms, { provider: result.provider, places: result.places.length });
  return { ...result, places: result.places.map(toNearby), ms };
}

function coordinate(value: unknown, max: number) {
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= max;
}

export const findNearby = createServerFn({ method: "POST" })
  .validator((data: { lat: number; lng: number }) => {
    if (!data || !coordinate(data.lat, 90) || !coordinate(data.lng, 180))
      throw new Error("Need a location");
    return { lat: data.lat, lng: data.lng };
  })
  .handler(async ({ data }) => {
    await guard("search");
    return lookupNearby(data.lat, data.lng);
  });

export const findTown = createServerFn({ method: "POST" })
  .validator((data: { query: string }) => {
    const query = typeof data?.query === "string" ? data.query.trim().slice(0, 120) : "";
    if (query.length < 3) throw new Error("Need a town or ZIP");
    return { query };
  })
  .handler(async ({ data }) => {
    await guard("town");
    return geocodePlace(data.query);
  });

/**
 * Menu for one establishment. The browser names the place only by id and
 * approximate coordinates; everything else comes from the server's own record.
 */
export const loadPlaceMenu = createServerFn({ method: "POST" })
  .validator(
    (
      data: PlaceRef & { purpose?: "open" | "prefetch" },
    ): PlaceRef & { purpose: "open" | "prefetch" } => {
      if (!data || typeof data.id !== "string" || !PLACE_ID_PATTERN.test(data.id))
        throw new Error("Need a place");
      if (!coordinate(data.lat, 90) || !coordinate(data.lng, 180)) throw new Error("Need a place");
      return {
        id: data.id,
        lat: data.lat,
        lng: data.lng,
        purpose: data.purpose === "prefetch" ? "prefetch" : "open",
      };
    },
  )
  .handler(async ({ data }) => {
    const client = await guard("menu");
    const place = await resolvePlace({ id: data.id, lat: data.lat, lng: data.lng });
    if (!place) {
      return {
        evidence: "INSUFFICIENT" as const,
        orders: [],
        note: "This place could not be confirmed. Search the area again.",
        pending: false,
        research: "none" as const,
      };
    }
    return sharedResearch(place, { clientKey: client, mode: data.purpose });
  });

/** Most places one list can ask about at once (both lanes of one search). */
const PEEK_MAX = 60;

/**
 * What GSG already knows about every listed place, in one request and without starting
 * research (Cycle 3A): saved menus appear in the list at once, and a recent "nothing found"
 * is shown as such. Places never researched are left out of the answer.
 */
export const peekPlaceMenus = createServerFn({ method: "POST" })
  .validator((data: { places: PlaceRef[] }): { places: PlaceRef[] } => {
    const list = Array.isArray(data?.places) ? data.places.slice(0, PEEK_MAX) : [];
    const places = list.filter(
      (p) =>
        p &&
        typeof p.id === "string" &&
        PLACE_ID_PATTERN.test(p.id) &&
        coordinate(p.lat, 90) &&
        coordinate(p.lng, 180),
    );
    if (places.length === 0) throw new Error("Need places");
    return { places: places.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })) };
  })
  .handler(async ({ data }) => {
    await guard("menu");
    const started = Date.now();
    const out: Record<string, MenuAnswer> = {};
    let next = 0;
    // A few lookups at a time: each one is a handful of database reads.
    const worker = async () => {
      while (next < data.places.length) {
        const ref = data.places[next++];
        // Stored records only: a peek never runs a new map search for an unknown id.
        const place = await resolvePlace(ref, async () => ({ places: [] })).catch(() => null);
        if (!place) continue;
        const known = await peekMenu(place).catch(() => null);
        if (known) out[ref.id] = known;
      }
    };
    await Promise.all(Array.from({ length: 10 }, worker));
    recordMetric("menu_peek_ms", Date.now() - started, {
      places: data.places.length,
      known: Object.keys(out).length,
    });
    return { menus: out };
  });
