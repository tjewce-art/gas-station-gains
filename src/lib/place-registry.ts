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
    // One statement for the whole answer (up to ~300 places), not one round trip per place.
    const rows = places.map((p) => ({
      id: p.id,
      name: p.name,
      address: p.detail,
      lat: p.lat,
      lng: p.lng,
      cuisine: p.cuisine ?? null,
      food_service: p.foodService,
      place_json: JSON.stringify(p),
    }));
    await sql.query(
      `insert into gsg_place (id, name, address, lat, lng, cuisine, food_service, place_json, resolved_at, updated_at)
       select distinct on (id) id, name, address, lat, lng, cuisine, food_service, place_json, now(), now()
         from jsonb_to_recordset($1::jsonb) as x(id text, name text, address text, lat double precision, lng double precision, cuisine text, food_service text, place_json text)
       on conflict (id) do update set name = excluded.name, address = excluded.address, lat = excluded.lat, lng = excluded.lng,
         cuisine = excluded.cuisine, food_service = excluded.food_service, place_json = excluded.place_json, resolved_at = now(), updated_at = now()`,
      [JSON.stringify(rows)],
    );
  } catch (error) {
    // Shared storage is optional for identity; the in-memory record and re-discovery still work.
    console.warn(
      "[gsg-place] remember failed",
      error instanceof Error ? error.message.slice(0, 160) : "",
    );
  }
}

/**
 * Establishments GSG already discovered within 6 miles of this exact point and saw
 * in the last 30 days, nearest first. Used only when the live map search fails,
 * and always labelled as such (never another location).
 */
export async function knownPlacesNear(
  lat: number,
  lng: number,
  now = Date.now(),
): Promise<DiscoveredPlace[]> {
  try {
    const sql = await getSql();
    const dLat = 6 / 69;
    const dLng = 6 / (69 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    const rows = await sql.query<{ place_json: string }>(
      `select place_json from gsg_place
        where place_json is not null and lat between $1 and $2 and lng between $3 and $4 and updated_at > $5
        limit 400`,
      [
        lat - dLat,
        lat + dLat,
        lng - dLng,
        lng + dLng,
        new Date(now - 30 * 86_400_000).toISOString(),
      ],
    );
    const { milesBetween, RADIUS_MILES } = await import("./discovery.ts");
    return rows
      .map((r) => JSON.parse(r.place_json) as DiscoveredPlace)
      .map((p) => ({ ...p, miles: Math.round(milesBetween(lat, lng, p.lat, p.lng) * 10) / 10 }))
      .filter((p) => p.miles <= RADIUS_MILES)
      .sort((a, b) => a.miles - b.miles)
      .slice(0, 40);
  } catch {
    return [];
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
export async function resolvePlace(
  ref: PlaceRef,
  rediscover: Discover = discover,
): Promise<DiscoveredPlace | null> {
  if (!PLACE_ID_PATTERN.test(ref.id)) return null;
  const known = memory.get(ref.id);
  if (known && near(known, ref)) return known;
  try {
    const sql = await getSql();
    const rows = await sql.query<{ place_json: string | null }>(
      "select place_json from gsg_place where id = $1 and place_json is not null",
      [ref.id],
    );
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

/** Shared-website reuse radius: beyond it, regional menus and prices may differ. */
export const SAME_SITE_RADIUS_MILES = 25;

/**
 * Is `menuUrl` a page that applies to every location listing `website` (Cycle 2)? Only a plain
 * page on the listed site itself: same host, no query or fragment (store selection, sessions),
 * no store, location or ordering path, no numeric store ids. Ordering platforms and location
 * pages are per store, so they never qualify.
 */
export function sharedMenuPage(menuUrl: string | null | undefined, website: string) {
  if (!menuUrl) return false;
  let page: URL;
  let site: URL;
  try {
    page = new URL(menuUrl);
    site = new URL(website);
  } catch {
    return false;
  }
  const host = (url: URL) => url.hostname.replace(/^www\./, "").toLowerCase();
  if (host(page) !== host(site)) return false;
  if (page.search || (page.hash && page.hash !== "#")) return false;
  const path = page.pathname.toLowerCase();
  if (
    /(^|\/)(stores?|locations?|loc|find-us|order|order-online|ordering|online-ordering|cart|checkout)(\/|$|[-_.])/.test(
      path,
    )
  )
    return false;
  if (/\/\d{3,}(\/|$)/.test(path)) return false;
  return true;
}

/**
 * Another place whose saved menu this place may reuse (DEC-046, Cycle 2): the same listed
 * website, the same normalized name, within SAME_SITE_RADIUS_MILES, AND the saved menu was read
 * from a page that applies to both (`sharedMenuPage`). Proximity, a name or a shared domain alone
 * never suffice. Recognized chains never reach this path; they use verified chain applicability.
 */
export async function sameSiteMenuKey(place: {
  id: string;
  website?: string | null;
  name: string;
  lat: number;
  lng: number;
}): Promise<string | null> {
  if (!place.website || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
  const dLat = SAME_SITE_RADIUS_MILES / 69;
  const dLng = dLat / Math.max(0.2, Math.cos((place.lat * Math.PI) / 180));
  const sql = await getSql();
  const rows = await sql.query<{ id: string; name: string; source_url: string | null }>(
    `select p.id, p.name, m.source_url from gsg_place p join gsg_menu m on m.place_id = p.id
      where p.place_json is not null and (p.place_json::jsonb ->> 'website') = $1 and p.id <> $2
        and p.lat between $3 and $4 and p.lng between $5 and $6
        and m.evidence <> 'INSUFFICIENT' and m.expires_at > now()
      order by m.researched_at desc limit 20`,
    [
      place.website,
      place.id,
      place.lat - dLat,
      place.lat + dLat,
      place.lng - dLng,
      place.lng + dLng,
    ],
  );
  const name = sameName(place.name);
  const website = place.website;
  return (
    rows.find((row) => sameName(row.name) === name && sharedMenuPage(row.source_url, website))
      ?.id ?? null
  );
}

function sameName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}
