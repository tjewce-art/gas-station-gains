import { createServerFn } from "@tanstack/react-start";
import { discover, geocodePlace, type DiscoveredPlace, type DiscoveryResult } from "./discovery";
import { libraryNear, peekMenu, sharedResearch, type MenuAnswer } from "./food-store";
import { judgedMacros, qualifies } from "./rank";
import type { Order } from "./order";
import { recordMetric } from "./perf";
import { loadChainRegistry } from "./chain-registry";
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
  // Chains detected from the directory (DEC-051), loaded once an hour.
  await loadChainRegistry();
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

/**
 * One establishment by name near a point (DEC-079), for a place the area list does not show.
 * Found places are recorded by the server, so opening one reads its menu like any other place.
 */
export const findPlace = createServerFn({ method: "POST" })
  .validator((data: { query: string; lat: number; lng: number }) => {
    const query = typeof data?.query === "string" ? data.query.trim().slice(0, 80) : "";
    if (query.length < 3) throw new Error("Need a place name");
    if (!coordinate(data.lat, 90) || !coordinate(data.lng, 180)) throw new Error("Need a location");
    return { query, lat: data.lat, lng: data.lng };
  })
  .handler(async ({ data }) => {
    await guard("place");
    const { searchPlacesByName } = await import("./place-search");
    const result = await searchPlacesByName(data.query, data.lat, data.lng);
    await rememberPlaces(result.places);
    return { places: result.places.map(toNearby), mapAnswered: result.mapAnswered };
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
    // A place found by name and opened joins the directory, so the area list keeps it (DEC-079).
    if (place.foundBy === "search" && data.purpose === "open") await keepSearchedPlace(place);
    return sharedResearch(place, { clientKey: client, mode: data.purpose });
  });

async function keepSearchedPlace(place: NearbyPlace | import("./discovery").DiscoveredPlace) {
  try {
    const { stateAt } = await import("./discovery");
    const { addDirectoryPlaces, directoryCoverage } = await import("./directory");
    const where = await stateAt(place.lat, place.lng);
    const covered = (await directoryCoverage()).some((c) => c.region === where?.state);
    if (where && covered) await addDirectoryPlaces([place], where.state, "search");
  } catch (error) {
    // The menu still opens; the place is simply not added to the area list this time.
    console.warn("[gsg-place-search] keep failed", error instanceof Error ? error.message.slice(0, 120) : "");
  }
}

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

/** Most saved places one library answer covers. */
const LIBRARY_MAX = 120;
/** Most candidate meals sent per place in the list answer; the full menu loads when a place opens. */
const CANDIDATES_PER_PLACE = 15;

/** The fields the list needs to rank a meal; the rest of the item stays on the server. */
function compact(order: Order): Order {
  return {
    id: order.id,
    intent: order.intent,
    title: order.title,
    minutes: "",
    lines: order.lines.slice(0, 1).map((line) => ({ ...line, detail: undefined })),
    price: null,
    note: "",
    evidence: order.evidence,
    sourceUrl: order.sourceUrl,
    nutritionStatus: order.nutritionStatus,
    nutritionLabel: order.nutritionLabel,
    estimate: order.estimate,
    locationCheck: order.locationCheck,
    availability: order.availability,
    servedNow: order.servedNow,
    timeNote: order.timeNote,
    tags: order.tags,
  };
}

/** What a list needs from a saved answer: meals that can qualify in some lane, and an honest note. */
export function listAnswer(answer: MenuAnswer, lane: "quick" | "lunch") {
  const candidates = answer.orders
    .filter((order) => qualifies(order, "quick"))
    .sort((a, b) => {
      const da = judgedMacros(a);
      const db = judgedMacros(b);
      return (db ? db.p / db.cal : 0) - (da ? da.p / da.cal : 0);
    })
    .slice(0, CANDIDATES_PER_PLACE)
    .map(compact);
  let note = answer.note;
  if (candidates.length === 0 && answer.orders.length > 0) {
    note = answer.orders.some((order) => judgedMacros(order))
      ? lane === "lunch"
        ? "Menu found, no full meal reaches 20 g protein."
        : "Menu found, nothing reaches 12 g protein."
      : "Menu found, nutrition data unavailable for its dishes.";
  }
  return { ...answer, orders: candidates, note, items: answer.orders.length };
}

/**
 * Search reads the saved library (milestone "real meals", 2026-12-11): every place within the
 * 6-mile radius that GSG has a saved menu, a recorded miss or a chain menu for, with its candidate
 * meals, in one compact answer. Asked in parallel with discovery; starts no research.
 */
export const savedNearby = createServerFn({ method: "POST" })
  .validator((data: { lat: number; lng: number }) => {
    if (!data || !coordinate(data.lat, 90) || !coordinate(data.lng, 180))
      throw new Error("Need a location");
    return { lat: data.lat, lng: data.lng };
  })
  .handler(async ({ data }) => {
    await guard("menu");
    const started = Date.now();
    const { milesBetween, RADIUS_MILES } = await import("./discovery");
    const known = await libraryNear(data.lat, data.lng, RADIUS_MILES, LIBRARY_MAX).catch(
      () => [] as DiscoveredPlace[],
    );
    const places = known
      .map((p) => ({
        ...p,
        miles: Math.round(milesBetween(data.lat, data.lng, p.lat, p.lng) * 10) / 10,
      }))
      .filter((p) => p.miles <= RADIUS_MILES);
    const menus: Record<string, ReturnType<typeof listAnswer>> = {};
    let next = 0;
    const worker = async () => {
      while (next < places.length) {
        const place = places[next++];
        const answer = await peekMenu(place).catch(() => null);
        if (answer)
          menus[place.id] = listAnswer(answer, place.lane === "quick" ? "quick" : "lunch");
      }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    recordMetric("library_ms", Date.now() - started, {
      places: places.length,
      known: Object.keys(menus).length,
    });
    return {
      places: places.filter((p) => menus[p.id]).map(toNearby),
      menus,
    };
  });
