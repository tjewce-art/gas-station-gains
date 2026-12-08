/**
 * Server-side establishment identity (register DIR-04, SEC-01, SEC-05, INT-21).
 *
 * Discovery results are recorded here by the server. Menu requests name a place
 * only by its provider id plus approximate coordinates; the server uses its own
 * record (name, website, chain) and never anything the browser sends. A place
 * the server cannot resolve is refused, so a visitor cannot attach any web page
 * to any id in the shared cache.
 */
import { getSql } from "./db.ts";
import { discover, type DiscoveredPlace } from "./discovery.ts";

const MEMORY_LIMIT = 5000;
const memory = new Map<string, DiscoveredPlace>();

export const PLACE_ID_PATTERN = /^[A-Za-z0-9:_\-./]{1,160}$/;

export type PlaceRef = { id: string; lat: number; lng: number };

function remember(place: DiscoveredPlace) {
  memory.delete(place.id);
  memory.set(place.id, place);
  if (memory.size > MEMORY_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest !== undefined) memory.delete(oldest);
  }
}

/** Records places the server itself discovered. Best effort to shared storage. */
export async function rememberPlaces(places: DiscoveredPlace[], persist = true) {
  for (const place of places) remember(place);
  if (!persist || places.length === 0) return;
  try {
    const sql = await getSql();
    for (const place of places) {
      await sql.query(
        `insert into gsg_place (id, name, address, lat, lng, cuisine, food_service, place_json, resolved_at, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, now(), now())
         on conflict (id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng,
           cuisine = excluded.cuisine, food_service = excluded.food_service, place_json = excluded.place_json, resolved_at = now(), updated_at = now()`,
        [place.id, place.name, place.detail, place.lat, place.lng, place.cuisine ?? null, place.foodService, JSON.stringify(place)],
      );
    }
  } catch {
    // Shared storage is optional for identity; the in-memory record and re-discovery still work.
  }
}

function near(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  return Math.abs(a.lat - b.lat) < 0.02 && Math.abs(a.lng - b.lng) < 0.02;
}

type Discover = (lat: number, lng: number) => Promise<{ places: DiscoveredPlace[] }>;

/**
 * Resolves a client reference to the server's own record, or null.
 * Order: this instance's memory → shared storage → fresh discovery around the coordinates.
 */
export async function resolvePlace(ref: PlaceRef, rediscover: Discover = discover): Promise<DiscoveredPlace | null> {
  if (!PLACE_ID_PATTERN.test(ref.id)) return null;
  const known = memory.get(ref.id);
  if (known && near(known, ref)) return known;
  try {
    const sql = await getSql();
    const rows = await sql.query<{ place_json: string | null }>("select place_json from gsg_place where id = $1 and place_json is not null", [ref.id]);
    if (rows[0]?.place_json) {
      const stored = JSON.parse(rows[0].place_json) as DiscoveredPlace;
      if (stored.id === ref.id && near(stored, ref)) {
        remember(stored);
        return stored;
      }
    }
  } catch {
    // Fall through to discovery.
  }
  try {
    const result = await rediscover(ref.lat, ref.lng);
    await rememberPlaces(result.places);
    const found = result.places.find((place) => place.id === ref.id);
    return found && near(found, ref) ? found : null;
  } catch {
    return null;
  }
}

/** For tests. */
export function forgetPlaces() {
  memory.clear();
}
