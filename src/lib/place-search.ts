/**
 * Find one establishment by name (DEC-079, owner 2026-12-22: "we should be able to search a
 * specific place in the app and find it even if it doesn't come up in the area search").
 *
 * Sources, all free and keyless: GSG's own directory and places it already knows, then
 * OpenStreetMap (Overpass by name near the point, and the Nominatim search as a second reader).
 * The browser sends only the words and a point; every place returned comes from those sources,
 * never from the browser, and the server records it so its menu can be read when opened.
 */
import {
  BAR_KINDS,
  directoryPlace,
  mapsUrl,
  mergeDuplicates,
  milesBetween,
  overpass,
  placesFromElements,
  sameEstablishment,
  type DiscoveredPlace,
  type OsmElement,
} from "./discovery.ts";
import { nominatimTurn, safeFetchJson } from "./safe-fetch.ts";

/** How far from the point a name search looks. */
export const SEARCH_MILES = 30;
const MAX_RESULTS = 8;

const FOOD_AMENITIES = ["restaurant", "fast_food", "cafe", "food_court", "ice_cream", "fuel", ...BAR_KINDS];
const FOOD_SHOPS = ["convenience", "deli", "supermarket", "bakery", "greengrocer"];

/** Lower-case words of a search: letters, digits, "&", "'" and "-" only (safe inside a map query). */
export function searchWords(query: string): string[] {
  return query
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^\p{L}\p{N}&' -]+/gu, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ""))
    .filter((w) => w.length > 0)
    .slice(0, 5);
}

/** Overpass query for food places whose name contains the words in order, near the point. */
export function nameQuery(words: string[], lat: number, lng: number) {
  const pattern = words.join(".*");
  const around = `(around:${Math.round(SEARCH_MILES * 1609)},${lat.toFixed(5)},${lng.toFixed(5)})`;
  const name = `["name"~"${pattern}",i]`;
  return (
    `[out:json][timeout:10];(` +
    `nwr${name}["amenity"~"^(${FOOD_AMENITIES.join("|")})$"]${around};` +
    `nwr${name}["shop"~"^(${FOOD_SHOPS.join("|")})$"]${around};` +
    `);out center 40;`
  );
}

type NominatimRow = {
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  category?: string;
  type?: string;
  name?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
};

/** A Nominatim answer as map elements (same ids as Overpass), food places only. */
export function nominatimElements(rows: NominatimRow[]): OsmElement[] {
  const out: OsmElement[] = [];
  for (const row of rows) {
    const kind = row.type ?? "";
    const food =
      (row.category === "amenity" && FOOD_AMENITIES.includes(kind)) ||
      (row.category === "shop" && FOOD_SHOPS.includes(kind));
    if (!food || !row.name || row.osm_id == null) continue;
    const a = row.address ?? {};
    const extra = row.extratags ?? {};
    out.push({
      type: row.osm_type,
      id: row.osm_id,
      lat: Number(row.lat),
      lon: Number(row.lon),
      tags: {
        ...extra,
        name: row.name,
        [row.category as string]: kind,
        ...(a.house_number ? { "addr:housenumber": a.house_number } : {}),
        ...(a.road ? { "addr:street": a.road } : {}),
        ...(a.city || a.town || a.suburb || a.village
          ? { "addr:city": a.city || a.town || a.suburb || a.village }
          : {}),
      },
    });
  }
  return out;
}

async function fromNominatim(words: string[], lat: number, lng: number) {
  const dLat = SEARCH_MILES / 69;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const box = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((v) => v.toFixed(4)).join(",");
  const url =
    "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&countrycodes=us" +
    `&addressdetails=1&extratags=1&bounded=1&viewbox=${box}&q=${encodeURIComponent(words.join(" "))}`;
  await nominatimTurn();
  const answer = await safeFetchJson<NominatimRow[]>(url);
  if (!answer.ok || !Array.isArray(answer.data)) return { elements: [], answered: false };
  return { elements: nominatimElements(answer.data), answered: true };
}

/** The promise's answer, or `fallback` after `ms`. */
function within<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([promise, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

/** Longest a name search waits for the map servers (both are asked at once). */
const MAP_WAIT_MS = 6000;

/** Every word appears in the name (so "makara" never matches "Macaroni Grill"). */
export function nameMatches(name: string, words: string[]) {
  const n = name.toLowerCase();
  return words.every((w) => n.includes(w));
}

export type PlaceSearchResult = {
  places: DiscoveredPlace[];
  /** False when the map sources did not answer, so a place may exist that was not found. */
  mapAnswered: boolean;
};

/**
 * Places named like the search near the point, nearest first: the directory first, then the
 * map for anything the directory does not list. Map places are marked `foundBy: "search"`.
 */
export async function searchPlacesByName(
  query: string,
  lat: number,
  lng: number,
): Promise<PlaceSearchResult> {
  const words = searchWords(query);
  if (words.join("").length < 3) return { places: [], mapAnswered: true };
  const withMiles = <T extends Omit<DiscoveredPlace, "miles" | "mapsUrl">>(p: T) => ({
    ...p,
    miles: Math.round(milesBetween(lat, lng, p.lat, p.lng) * 10) / 10,
    mapsUrl: mapsUrl(p.lat, p.lng, p.name),
  });

  const directoryAsk = import("./directory.ts")
    .then((d) => d.directoryByName(words, lat, lng, SEARCH_MILES, MAX_RESULTS))
    .then((rows) => rows.map((row) => withMiles(directoryPlace(row))))
    .catch(() => [] as DiscoveredPlace[]);
  // Both map readers at once (Overpass by name, Nominatim's search); each is capped, so a slow
  // public server delays the answer by at most MAP_WAIT_MS. Nothing found is said, never invented.
  const none = { elements: [] as OsmElement[], answered: false };
  const searchAsk = within(fromNominatim(words, lat, lng).catch(() => none), MAP_WAIT_MS, none);
  const nameAsk = within(overpass(nameQuery(words, lat, lng)).catch(() => none), MAP_WAIT_MS, none);
  // Once Nominatim has answered, Overpass (slower for a wide name search) gets 1.5 s more at most.
  const nameSoon = Promise.race([
    nameAsk,
    searchAsk.then((r) => (r.answered ? within(nameAsk, 1500, none) : nameAsk)),
  ]);
  // Government food-establishment lists covering the point, by name (DEC-080).
  const governmentAsk = import("./place-sources.ts")
    .then((sources) =>
      Promise.all(
        sources
          .governmentSourcesAt(lat, lng)
          .map((source) =>
            within(
              sources
                .readGovernment(source, { box: sources.boxAround(lat, lng, SEARCH_MILES), words })
                .catch(() => ({ ok: false, places: [] })),
              MAP_WAIT_MS,
              { ok: false, places: [] },
            ),
          ),
      ),
    )
    .catch(() => []);
  const [listed, byName, bySearch, government] = await Promise.all([
    directoryAsk,
    nameSoon,
    searchAsk,
    governmentAsk,
  ]);
  const elements = [...byName.elements, ...bySearch.elements];
  const answered = byName.answered || bySearch.answered || government.some((g) => g.ok);
  const governmentPlaces = government
    .flatMap((g) => g.places)
    .map((p) => withMiles(p))
    .filter((p) => p.miles <= SEARCH_MILES);
  // One entry per establishment: the directory first, then the map, then government lists.
  const kept: DiscoveredPlace[] = [...listed];
  const mapPlaces: DiscoveredPlace[] = [];
  for (const p of [...placesFromElements(elements, lat, lng, SEARCH_MILES), ...mergeDuplicates(governmentPlaces)]) {
    if (!nameMatches(p.name, words) || kept.some((d) => sameEstablishment(d, p))) continue;
    kept.push(p);
    mapPlaces.push({ ...p, foundBy: "search" as const });
  }
  const places = [...listed.filter((p) => nameMatches(p.name, words)), ...mapPlaces]
    .sort((a, b) => a.miles - b.miles)
    .slice(0, MAX_RESULTS);
  return { places, mapAnswered: answered };
}
