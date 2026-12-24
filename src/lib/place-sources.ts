/**
 * Place sources (DEC-080): every free source GSG reads to know which food places exist.
 *
 * Owner 2026-12-22: "We need to have methods and ways of getting this information across the
 * board in any and every state for any and every restaurant ... a whole armory of different ways
 * to pull restaurant data". One restaurant missing (Makara, Jackson Heights) was a symptom: about
 * 1 in 4 licensed food places around it were not in the Overture data.
 *
 * Government food-establishment lists (health inspections, food permits) are the most complete
 * record of who serves food: every licensed kitchen is on them, new ones included. Hundreds of
 * cities, counties and states publish one on Socrata. They are not written in by hand: the finder
 * (`scripts/sources/find-government.mjs`) searches the national Socrata catalog, maps each list's
 * columns by name and type, checks it live (enough current rows with coordinates, a real food
 * list), and writes `place-sources.generated.ts`. Every source there is then used automatically
 * wherever it covers: area searches fill directory gaps from it and the name search asks it.
 * Each run is logged (gsg_source_run), and a source that keeps failing is rested, so a list that
 * moves or breaks never slows customers down.
 */
import { placeFromRecord, type DiscoveredPlace } from "./discovery.ts";
import { safeFetchJson } from "./safe-fetch.ts";
import { FOUND_SOURCES } from "./place-sources.generated.ts";

export type SocrataSource = {
  id: string;
  label: string;
  /** Who publishes the data (credits). */
  attribution: string;
  /** Two-letter state the list covers (most of it). */
  region: string;
  domain: string;
  dataset: string;
  /** [minLat, minLng, maxLat, maxLng] measured from the list itself. */
  box: [number, number, number, number];
  fields: {
    name: string;
    /** Per-establishment id (license, permit, CAMIS). Without one, name and point identify it. */
    id?: string;
    lat?: string;
    lng?: string;
    /** A point or location column, when there are no plain latitude/longitude columns. */
    point?: string;
    /** Latest inspection or permit date; places not seen for `activeMonths` are left out. */
    date?: string;
    number?: string;
    street?: string;
    city?: string;
    zip?: string;
    phone?: string;
    category?: string;
  };
  activeMonths?: number;
  /** Date values that mean "new, not inspected yet" (kept: they are the newest places). */
  newDates?: string[];
  /**
   * One row per inspection: rows are grouped per place by the publisher's columns. The finder
   * turns grouping off for lists too large to group quickly; their rows are read latest first.
   */
  perInspection?: boolean;
  /** Kind when the category says nothing (a retail food store list: "convenience"). */
  defaultKind?: string;
};

/** Kinds for a category text; null for places that do not serve the public (schools, care homes). */
export function kindsForCategory(text: string, fallback = "restaurant"): string[] | null {
  const t = text.toLowerCase();
  if (
    /school|elementary|preschool|academy|university|college|youth|daycare|day care|child care|nursing|hospital|assisted living|adult care|senior|correction|jail|prison|camp\b|shelter|church|caterer|commissary|vending|temporary|mobile|food truck|cottage|warehouse|wholesale|processor|manufactur|institution/.test(
      t,
    )
  )
    return null;
  if (/coffee|tea\b|juice|smoothie|bottled beverage|cafe/.test(t)) return ["cafe"];
  if (/bakery|donut|bagel|pretzel/.test(t)) return ["bakery"];
  if (/frozen dessert|ice cream/.test(t)) return ["ice_cream"];
  if (/sandwich|deli/.test(t)) return ["deli"];
  if (/grocery|supermarket/.test(t)) return ["supermarket"];
  if (/convenience|gas station|retail food|food store|market/.test(t)) return ["convenience"];
  if (/restaurant|food service|eating|tavern|bar\b|grill|pizza|fast food|take ?out|cuisine/.test(t))
    return ["restaurant"];
  return [fallback];
}

/** NYC's list, checked by hand (DEC-080); the rest come from the finder. */
const CHECKED: SocrataSource[] = [
  {
    id: "nyc-doh",
    label: "NYC restaurant inspections",
    attribution: "NYC Department of Health and Mental Hygiene, via NYC Open Data",
    region: "NY",
    domain: "data.cityofnewyork.us",
    dataset: "43nn-pn8j",
    box: [40.49, -74.26, 40.92, -73.69],
    fields: {
      id: "camis",
      name: "dba",
      lat: "latitude",
      lng: "longitude",
      date: "inspection_date",
      number: "building",
      street: "street",
      city: "boro",
      zip: "zipcode",
      phone: "phone",
      category: "cuisine_description",
    },
    activeMonths: 24,
    newDates: ["1900-01-01T00:00:00.000"],
    perInspection: true,
  },
];

export const GOVERNMENT_SOURCES: SocrataSource[] = [
  ...CHECKED,
  ...FOUND_SOURCES.filter((s) => !CHECKED.some((c) => c.dataset === s.dataset)),
];

export function covers(source: SocrataSource, lat: number, lng: number) {
  const [a, b, c, d] = source.box;
  return lat >= a && lat <= c && lng >= b && lng <= d;
}

/** Small words kept lower case, and words kept upper case, when a name arrives in capitals. */
const SMALL = new Set(["a", "an", "and", "at", "de", "del", "di", "el", "en", "for", "in", "la", "las", "los", "of", "on", "or", "the", "y"]);
const UPPER = new Set(["bbq", "nyc", "ny", "usa", "ii", "iii", "iv", "llc", "jfk", "lga", "dj", "tv"]);

/** "MR. CEBA'S BBQ OF NYC" → "Mr. Ceba's BBQ of NYC". Mixed-case names are left as published. */
export function displayName(name: string) {
  const trimmed = name.replace(/\s+/g, " ").trim();
  if (trimmed !== trimmed.toUpperCase() || !/[A-Z]/.test(trimmed)) return trimmed;
  return trimmed
    .toLowerCase()
    .split(" ")
    .map((word, i) => {
      if (UPPER.has(word.replace(/[^a-z]/g, ""))) return word.toUpperCase();
      if (i > 0 && SMALL.has(word)) return word;
      return word.replace(/(^|[-(/&])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
    })
    .join(" ");
}

function soqlNumber(n: number) {
  return Number.isFinite(n) ? n.toFixed(6) : "0";
}

/** Words for a SoQL `like` (letters, digits, space, & ' - only; quotes doubled). */
function soqlWord(word: string) {
  return word.replace(/[^\p{L}\p{N} &'-]/gu, "").replace(/'/g, "''").toUpperCase();
}

/** Column names come from the finder or this file, never from a request; checked anyway. */
const COLUMN = /^[a-z_][a-z0-9_]{0,62}$/;

/** The SoQL query for places in a box, or named like the words, seen within `activeMonths`. */
export function socrataQuery(
  source: SocrataSource,
  where: { box?: [number, number, number, number]; words?: string[] },
  now = Date.now(),
) {
  const f = source.fields;
  const place = [f.id, f.name, f.lat, f.lng, f.point, f.number, f.street, f.city, f.zip, f.phone, f.category];
  const cols = [...new Set(place.filter((c): c is string => Boolean(c)))];
  if (!cols.every((c) => COLUMN.test(c)) || (f.date && !COLUMN.test(f.date)))
    throw new Error(`bad column in source ${source.id}`);
  const parts: string[] = [];
  if (f.lat && f.lng) {
    parts.push(`${f.lat} is not null`);
    if (where.box) {
      const [a, b, c, d] = where.box;
      // Some publishers store coordinates as text; the cast reads both.
      parts.push(`${f.lat}::number between ${soqlNumber(a)} and ${soqlNumber(c)}`);
      parts.push(`${f.lng}::number between ${soqlNumber(b)} and ${soqlNumber(d)}`);
    }
  } else if (f.point) {
    parts.push(`${f.point} is not null`);
    if (where.box) {
      const [a, b, c, d] = where.box;
      parts.push(`within_box(${f.point}, ${soqlNumber(c)}, ${soqlNumber(b)}, ${soqlNumber(a)}, ${soqlNumber(d)})`);
    }
  }
  for (const w of where.words ?? []) parts.push(`upper(${f.name}) like '%${soqlWord(w)}%'`);
  if (f.date && source.activeMonths) {
    const since = new Date(now - source.activeMonths * 30.44 * 86_400_000).toISOString().slice(0, 10);
    const fresh = [`${f.date} > '${since}'`, ...(source.newDates ?? []).map((d) => `${f.date} = '${d}'`)];
    parts.push(`(${fresh.join(" or ")})`);
  }
  // One row per place: lists with a row per inspection are grouped by the place's own columns
  // (point columns cannot be grouped; those lists are de-duplicated after reading).
  const group = source.perInspection && !f.point;
  const params = new URLSearchParams({
    $select: cols.join(","),
    $where: parts.join(" and "),
    ...(group ? { $group: cols.join(",") } : {}),
    // Ungrouped lists with a row per visit: the latest rows first, so active places come first.
    ...(!group && f.date ? { $order: `${f.date} DESC` } : {}),
    $limit: group ? "3000" : "5000",
  });
  // A free Socrata app token (optional) raises the shared anonymous rate limit.
  const token = process.env.GSG_SOCRATA_APP_TOKEN?.trim();
  if (token) params.set("$$app_token", token);
  return `https://${source.domain}/resource/${source.dataset}.json?${params.toString()}`;
}

type Row = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Latitude and longitude of a row, from plain columns or a point/location column. */
function pointOf(source: SocrataSource, row: Row): { lat: number; lng: number } | null {
  const f = source.fields;
  let lat = NaN;
  let lng = NaN;
  if (f.lat && f.lng) {
    lat = Number(text(row[f.lat]));
    lng = Number(text(row[f.lng]));
  } else if (f.point) {
    const p = row[f.point] as
      | { coordinates?: [number, number]; latitude?: string; longitude?: string }
      | undefined;
    if (p && Array.isArray(p.coordinates)) [lng, lat] = p.coordinates.map(Number);
    else if (p) {
      lat = Number(p.latitude);
      lng = Number(p.longitude);
    }
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) < 1 || Math.abs(lng) < 1) return null;
  return { lat, lng };
}

const INSTITUTION_NAME = /\b(elementary|middle school|high school|public school|nursing home|hospital|day ?care|preschool|head start|rehabilitation|correctional|eldercare|assisted living|senior living|senior center)\b/i;

/** One published row as a GSG place (name tidied, kinds from the category), or null. */
export function rowPlace(source: SocrataSource, row: Row) {
  const f = source.fields;
  const point = pointOf(source, row);
  const name = text(row[f.name]);
  if (!point || !name) return null;
  const category = f.category ? text(row[f.category]) : "";
  const kinds = kindsForCategory(`${category} ${f.category ? "" : name}`, source.defaultKind);
  // Kitchens inside schools, hospitals and care homes are licensed too, but not open to the public.
  if (!kinds || INSTITUTION_NAME.test(name)) return null;
  const rawId = f.id ? text(row[f.id]) : `${name}-${point.lat.toFixed(5)}-${point.lng.toFixed(5)}`;
  if (!rawId) return null;
  const street = [f.number && text(row[f.number]), f.street && displayName(text(row[f.street]))]
    .filter(Boolean)
    .join(" ");
  const city = f.city ? displayName(text(row[f.city])) : "";
  const phone = f.phone ? text(row[f.phone]) : "";
  return placeFromRecord({
    id: `${source.id}-${rawId}`.replace(/[^A-Za-z0-9:_\-./]/g, "").slice(0, 150),
    name: displayName(name),
    lat: point.lat,
    lng: point.lng,
    kinds,
    detail: [street, city].filter(Boolean).join(", ") || "Nearby",
    phone: /\d{7,}/.test(phone.replace(/\D/g, "")) ? phone : undefined,
    cuisineTag: category.toLowerCase(),
  });
}

/** Places a government source lists in a box, or by name. An unanswered source gives `ok: false`. */
export async function readGovernment(
  source: SocrataSource,
  where: { box?: [number, number, number, number]; words?: string[] },
  timeoutMs = 6000,
): Promise<{ ok: boolean; places: Omit<DiscoveredPlace, "miles" | "mapsUrl">[] }> {
  if (resting(source.id)) return { ok: false, places: [] };
  const answer = await safeFetchJson<Row[]>(socrataQuery(source, where), {
    maxBytes: 8_000_000,
    timeoutMs,
  }).catch(() => ({ ok: false, data: null }));
  if (!answer.ok || !Array.isArray(answer.data)) {
    noteFailure(source.id);
    return { ok: false, places: [] };
  }
  failures.delete(source.id);
  const byId = new Map<string, Omit<DiscoveredPlace, "miles" | "mapsUrl">>();
  for (const row of answer.data) {
    const place = rowPlace(source, row);
    if (place && !byId.has(place.id)) byId.set(place.id, place);
  }
  return { ok: true, places: [...byId.values()] };
}

/** Consecutive failures per source on this instance; three in a row rest it for 30 minutes. */
const failures = new Map<string, { count: number; at: number }>();
function noteFailure(id: string) {
  const f = failures.get(id);
  failures.set(id, { count: (f?.count ?? 0) + 1, at: Date.now() });
}
function resting(id: string) {
  const f = failures.get(id);
  return Boolean(f && f.count >= 3 && Date.now() - f.at < 30 * 60_000);
}

/** Government sources that cover this point. */
export function governmentSourcesAt(lat: number, lng: number) {
  // Off switch for operations and hermetic tests: GSG_GOVERNMENT_SOURCES=off.
  if (process.env.GSG_GOVERNMENT_SOURCES === "off") return [];
  return GOVERNMENT_SOURCES.filter((s) => covers(s, lat, lng));
}

/** A box of `miles` around a point. */
export function boxAround(lat: number, lng: number, miles: number): [number, number, number, number] {
  const dLat = miles / 69;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  return [lat - dLat, lng - dLng, lat + dLat, lng + dLng];
}
