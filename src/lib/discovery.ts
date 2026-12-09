import { safeFetchJson } from "./safe-fetch.ts";

const RADIUS_METERS = 9656;
export const RADIUS_MILES = 6;

export type FoodService = "kitchen" | "packaged" | "none";

export type DiscoveredPlace = {
  id: string;
  name: string;
  miles: number;
  lane: "quick" | "lunch";
  detail: string;
  phone?: string;
  lat: number;
  lng: number;
  website?: string;
  /** Map brand id (Wikidata), used to find a regional brand's official site (DEC-043). */
  brandWikidata?: string;
  cuisine?: string;
  kinds: string[];
  foodService: FoodService;
  menuSlug?: string;
  /** Background chain research jobs only: the third-party listing slug used to fill nutrition gaps. */
  listingSlug?: string;
  mapsUrl: string;
};

export type DiscoveryResult = {
  places: DiscoveredPlace[];
  provider: "google" | "openstreetmap" | "none";
  error?: string;
};

export type OsmElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

export type ChainHit = { slug: string; key: string };

/** Exposed for state preloading: the chain listing index (shared per instance). */
export async function chainListingIndex() {
  try {
    return await chainIndex();
  } catch {
    return [] as ChainHit[];
  }
}

let chainCache: ChainHit[] | null = null;

type ZipRow = [number, number, string, string];

let zipIndex: Record<string, ZipRow> | null = null;

function zipCode(query: string) {
  const digits = query.trim();
  if (!/^\d{3,5}$/.test(digits)) return null;
  return digits.padStart(5, "0");
}

async function zipIndexLoad() {
  if (zipIndex) return zipIndex;
  try {
    const { readFile } = await import("node:fs/promises");
    const raw = await readFile(new URL("../data/us-zips.json", import.meta.url), "utf8");
    zipIndex = JSON.parse(raw) as Record<string, ZipRow>;
    return zipIndex;
  } catch {
    // The serverless bundle does not keep the JSON next to the compiled file.
    const bundled = (await import("../data/us-zips.json")) as unknown as {
      default?: Record<string, ZipRow>;
    } & Record<string, ZipRow>;
    zipIndex = (
      bundled.default && typeof bundled.default === "object" && !Array.isArray(bundled.default)
        ? bundled.default
        : bundled
    ) as Record<string, ZipRow>;
    return zipIndex;
  }
}

export async function geocodePlace(
  query: string,
): Promise<{ lat: number; lng: number; label: string } | null> {
  const text = query.trim();
  const zip = zipCode(text);
  if (!zip && (text.length < 3 || text.length > 80)) return null;
  if (zip) {
    const index = await zipIndexLoad();
    const row = index[zip];
    if (row) return { lat: row[0], lng: row[1], label: `${row[2]}, ${row[3]} ${zip}` };
  }
  if (text.length < 3) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(text)}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0 (food lookup)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as { lat?: string; lon?: string; display_name?: string }[];
  const row = rows[0];
  const lat = Number(row?.lat);
  const lng = Number(row?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, label: row?.display_name || text };
}

export function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const radius = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const lat1 = (aLat * Math.PI) / 180;
  const lat2 = (bLat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

function chainKey(value: string) {
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function mapsUrl(lat: number, lng: number, name: string) {
  const destination = encodeURIComponent(`${name} @ ${lat},${lng}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
}

function coordsOf(element: OsmElement) {
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat: Number(lat), lng: Number(lng) };
}

function closed(tags: Record<string, string>) {
  if (tags.disused === "yes" || tags.abandoned === "yes") return true;
  if (tags["disused:amenity"] || tags["abandoned:amenity"] || tags["was:amenity"]) return true;
  return false;
}

export function inferCuisine(name: string, kinds: string[], cuisineTag = "") {
  const text = `${name} ${kinds.join(" ")} ${cuisineTag}`.toLowerCase();
  const rules: [RegExp, string][] = [
    [/seafood|oyster|lobster|crab|fish market|fish house|poke/, "seafood"],
    [/jamaica|jamaican|\bjerk\b/, "jamaican"],
    [/sushi|sashimi|japanese|hibachi/, "japanese"],
    [/polish|polski|kielbasa|pierogi/, "polish"],
    [/greek|gyro|souvlaki/, "greek"],
    [/barbecue|barbeque|\bbbq\b|smokehouse/, "barbecue"],
    [/pizza|pizzeria/, "pizza"],
    [/mexican|taqueria|\btaco\b|burrito/, "mexican"],
    [/chinese|\bwok\b|szechuan|hunan/, "chinese"],
    [/thai|vietnamese|\bpho\b|ramen/, "asian"],
    [/indian|tandoor|biryani/, "indian"],
    [/steakhouse|chophouse/, "steakhouse"],
    [/cajun|creole/, "southern"],
    [/falafel|shawarma|kebab|lebanese/, "middle-eastern"],
    [/italian|salumeria/, "italian"],
    [/bagel/, "bagel"],
    [/deli|delicatessen/, "deli"],
    [/diner|dinette/, "diner"],
    [/burger/, "burger"],
    [/wing/, "wings"],
    [/sandwich|\bsub\b/, "sandwich"],
    [/grill|sports bar|tavern|\bpub\b|bar and grill/, "grill"],
  ];
  for (const [pattern, cuisine] of rules) {
    if (pattern.test(text)) return cuisine;
  }
  const tag = cuisineTag.toLowerCase().split(/[;,_]/)[0]?.trim();
  return tag || undefined;
}

function foodServiceFor(kinds: string[], cuisine?: string): FoodService {
  if (
    ["restaurant", "fast_food", "deli", "cafe", "food_court", "ice_cream", "bakery"].some((k) =>
      kinds.includes(k),
    ) ||
    cuisine
  )
    return "kitchen";
  if (
    kinds.includes("convenience") ||
    kinds.includes("supermarket") ||
    kinds.includes("greengrocer")
  )
    return "packaged";
  if (kinds.includes("fuel")) return "none";
  return "none";
}

function laneFor(kinds: string[], cuisine?: string): "quick" | "lunch" {
  if (kinds.includes("fuel") || kinds.includes("convenience") || kinds.includes("fast_food"))
    return "quick";
  if (cuisine === "burger" || cuisine === "sandwich") return "quick";
  return "lunch";
}

// Free public Overpass instances, most reliable first (measured from the beta 2026-12-09).
export const MIRRORS = [
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.osm.jp/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

export type MapTrace = { mirror: string; ring: number; outcome: string; ms: number }[];

async function overpass(
  query: string,
  trace?: MapTrace,
  ring = 0,
): Promise<{ elements: OsmElement[]; answered: boolean }> {
  const mirrors = MIRRORS;
  const ask = async (mirror: string) => {
    const started = Date.now();
    const note = (outcome: string) =>
      trace?.push({ mirror: new URL(mirror).hostname, ring, outcome, ms: Date.now() - started });
    try {
      const r = await askOnce(mirror);
      note(`ok ${r.elements.length}`);
      return r;
    } catch (e) {
      note(e instanceof Error ? e.message.slice(0, 60) : "error");
      throw e;
    }
  };
  const askOnce = async (mirror: string) => {
    const response = await fetch(mirror, {
      method: "POST",
      headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0" },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (!text.trim().startsWith("{")) {
      const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      throw new Error(
        `not json: ${(plain.match(/Error:?[^.]{0,140}/i)?.[0] ?? plain.trim()).slice(0, 160)}`,
      );
    }
    const data = JSON.parse(text) as { elements?: OsmElement[]; remark?: string };
    // A runtime error or timeout inside Overpass comes back as 200 with a remark and partial data.
    if (data.remark && /error|timed out|runtime/i.test(data.remark))
      throw new Error(`remark: ${data.remark.slice(0, 40)}`);
    return { elements: Array.isArray(data.elements) ? data.elements : [], answered: true };
  };
  // Hedged: the next mirror starts only when the previous one fails or stalls, not all at once.
  // A second pass retries after a short pause: public instances often fail for a few seconds at a time.
  const plan = [...mirrors, ...mirrors.slice(0, 2)];
  return new Promise((resolve) => {
    let pending = plan.length;
    let done = false;
    let next = 0;
    const launch = () => {
      if (done || next >= plan.length) return;
      const index = next++;
      const mirror = plan[index];
      const stall = setTimeout(launch, HEDGE_MS);
      const go = () =>
        ask(mirror)
          .then((r) => {
            clearTimeout(stall);
            if (!done) {
              done = true;
              resolve(r);
            }
          })
          .catch(() => {
            clearTimeout(stall);
            pending -= 1;
            if (next < plan.length) launch();
            else if (pending <= 0 && !done) {
              done = true;
              resolve({ elements: [], answered: false });
            }
          });
      if (index >= mirrors.length) setTimeout(go, RETRY_PAUSE_MS);
      else void go();
    };
    launch();
  });
}

const RETRY_PAUSE_MS = 1000;
const HEDGE_MS = 3000;

/** Diagnostics: each mirror asked a minimal query and the discovery query, one at a time. */
export async function probeMirrors(lat: number, lng: number) {
  const simple = `[out:json][timeout:8];node["amenity"="fuel"](around:1600,${lat},${lng});out 5;`;
  const out: { mirror: string; simple: string; union: string }[] = [];
  for (const mirror of MIRRORS) {
    const ask = async (query: string) => {
      const started = Date.now();
      try {
        const r = await fetch(mirror, {
          method: "POST",
          headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0" },
          body: new URLSearchParams({ data: query }),
          signal: AbortSignal.timeout(12000),
        });
        const text = await r.text();
        const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
        return `${r.status} ${Date.now() - started}ms ${text.trim().startsWith("{") ? "json" : (plain.match(/Error:?[^.]{0,100}/i)?.[0] ?? plain.slice(0, 80))}`;
      } catch (e) {
        const cause = (e as { cause?: { code?: string; message?: string } }).cause;
        return `failed ${Date.now() - started}ms ${String(cause?.code ?? cause?.message ?? e).slice(0, 80)}`;
      }
    };
    out.push({
      mirror: new URL(mirror).hostname,
      simple: await ask(simple),
      union: await ask(unionQuery(lat, lng, 1600)),
    });
  }
  return out;
}

async function chainIndex(): Promise<ChainHit[]> {
  if (chainCache) return chainCache;
  const { ok, data } = await safeFetchJson<{ restaurants?: { name?: string; slug?: string }[] }>(
    "https://healthyfastfood.org/api/v1/restaurants",
    { timeoutMs: 8000 },
  );
  if (!ok || !data) return [];
  chainCache = (data.restaurants ?? [])
    .map((row) => ({ slug: row.slug ?? "", key: chainKey(row.name ?? "") }))
    .filter((row) => row.slug && row.key.length >= 4)
    .sort((a, b) => b.key.length - a.key.length);
  return chainCache;
}

/**
 * Ties a place to a chain listing (CHN-04 identity, Phase 1 strictness):
 * the place name must equal the chain name, or the map's brand tag must.
 * "Wendy's Diner" no longer matches "Wendy's" unless the map's brand tag says Wendy's.
 */
export function matchChain(name: string, brand: string, index: ChainHit[]) {
  const nameKey = chainKey(name);
  const brandKey = chainKey(brand);
  for (const chain of index) {
    if (nameKey === chain.key || (brandKey && brandKey === chain.key)) return chain.slug;
  }
  return undefined;
}

function consider(
  places: DiscoveredPlace[],
  seen: Set<string>,
  originLat: number,
  originLng: number,
  place: Omit<DiscoveredPlace, "miles" | "mapsUrl"> & { miles?: number },
) {
  const miles = milesBetween(originLat, originLng, place.lat, place.lng);
  if (miles > RADIUS_MILES) return;
  const key =
    place.id || `${place.name.toLowerCase()}@${place.lat.toFixed(3)},${place.lng.toFixed(3)}`;
  if (seen.has(key)) return;
  seen.add(key);
  places.push({
    ...place,
    miles: Math.round(miles * 10) / 10,
    mapsUrl: mapsUrl(place.lat, place.lng, place.name),
  });
}

function closest(places: DiscoveredPlace[], count: number) {
  return places
    .slice()
    .sort((a, b) => a.miles - b.miles)
    .slice(0, count);
}

function pickLane(places: DiscoveredPlace[], lane: "quick" | "lunch") {
  const rows = places.filter((place) => place.lane === lane);
  if (lane === "lunch") return closest(rows, 24);
  const fuel = closest(
    rows.filter((place) => place.kinds.includes("fuel")),
    8,
  );
  const stores = closest(
    rows.filter((place) => place.kinds.includes("convenience")),
    8,
  );
  const fast = closest(
    rows.filter((place) => place.kinds.includes("fast_food") || place.foodService === "kitchen"),
    8,
  );
  const mixed = [...fuel, ...stores, ...fast];
  const seen = new Set<string>();
  const diverse = mixed.filter((place) => {
    if (seen.has(place.id)) return false;
    seen.add(place.id);
    return true;
  });
  if (diverse.length >= 8) return closest(diverse, 16);
  return closest(rows, 16);
}

async function fromGoogle(lat: number, lng: number): Promise<DiscoveryResult | null> {
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  // Paid provider: used only with explicit owner approval recorded in the decision log (FIN-01, EVD-06).
  if (!key || process.env.GSG_PAID_DISCOVERY_APPROVED !== "1") return null;
  const groups: { types: string[]; lane: "quick" | "lunch"; kind: string }[] = [
    { types: ["gas_station"], lane: "quick", kind: "fuel" },
    { types: ["convenience_store"], lane: "quick", kind: "convenience" },
    { types: ["fast_food_restaurant"], lane: "quick", kind: "fast_food" },
    { types: ["restaurant"], lane: "lunch", kind: "restaurant" },
    { types: ["sandwich_shop", "deli"], lane: "lunch", kind: "deli" },
    { types: ["pizza_restaurant"], lane: "lunch", kind: "restaurant" },
  ];
  const seen = new Set<string>();
  const places: DiscoveredPlace[] = [];
  let answered = false;
  let chains: ChainHit[] = [];
  try {
    chains = await chainIndex();
  } catch {
    chains = [];
  }
  // Each paid call reserves its estimated cost in the durable ledger first (FIN-03, FIN-07).
  // Without a durable database, or once the daily cap is reached, no paid call is made.
  const { reservePaidCall } = await import("./durable-limits.ts");
  const perCall = Number(process.env.GSG_GOOGLE_PLACES_USD_PER_CALL ?? "0.035");
  const allowed: typeof groups = [];
  for (const group of groups) {
    const reservation = await reservePaidCall({
      provider: "google-places",
      usd: Number.isFinite(perCall) && perCall >= 0 ? perCall : 0.035,
    });
    if (reservation.ok) allowed.push(group);
    else break;
  }
  if (!allowed.length) return null;
  await Promise.all(
    allowed.map(async (group) => {
      try {
        const response = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.location,places.types,places.primaryType,places.nationalPhoneNumber,places.websiteUri,places.businessStatus",
          },
          body: JSON.stringify({
            includedTypes: group.types,
            maxResultCount: 20,
            rankPreference: "DISTANCE",
            locationRestriction: {
              circle: { center: { latitude: lat, longitude: lng }, radius: RADIUS_METERS },
            },
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) return;
        answered = true;
        const data = (await response.json()) as {
          places?: {
            id?: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
            types?: string[];
            primaryType?: string;
            nationalPhoneNumber?: string;
            websiteUri?: string;
            businessStatus?: string;
          }[];
        };
        for (const row of data.places ?? []) {
          if (row.businessStatus === "CLOSED_PERMANENTLY") continue;
          const name = row.displayName?.text?.trim();
          const placeLat = row.location?.latitude;
          const placeLng = row.location?.longitude;
          if (!name || !Number.isFinite(placeLat) || !Number.isFinite(placeLng)) continue;
          const kinds = [group.kind, ...(row.types ?? []), row.primaryType ?? ""].filter(Boolean);
          const cuisine = inferCuisine(name, kinds, row.primaryType ?? "");
          consider(places, seen, lat, lng, {
            id: row.id ? `g-${row.id}` : `g-${name}-${placeLat}`.replace(/[^A-Za-z0-9:_\-./]/g, ""),
            name,
            lane: group.lane,
            detail: row.formattedAddress || "Nearby",
            phone: row.nationalPhoneNumber,
            lat: Number(placeLat),
            lng: Number(placeLng),
            website: row.websiteUri,
            cuisine,
            kinds,
            foodService: foodServiceFor(kinds, cuisine),
            menuSlug: matchChain(name, "", chains),
          });
        }
      } catch {
        return;
      }
    }),
  );
  if (!answered) {
    return {
      places: [],
      provider: "google",
      error: "Google Places did not answer. No other town was substituted.",
    };
  }
  return {
    places: [...pickLane(places, "quick"), ...pickLane(places, "lunch")],
    provider: "google",
  };
}

/** Food establishments of every kind: restaurants, cafés, fast food, delis, bakeries, grocery and convenience stores, fuel stations. */
const FOOD_FILTERS = [
  '["amenity"~"^(fuel|fast_food|restaurant|cafe|food_court|ice_cream)$"]',
  '["shop"~"^(convenience|deli|supermarket|bakery|greengrocer)$"]',
];
/** Overpass cannot sort by distance, so nearer rings are asked separately: a capped answer is still the nearby places. */
const RINGS_METERS = [1600, 4000, RADIUS_METERS];
const RING_CAP = 300;

export function unionQuery(lat: number, lng: number, radius: number, cap = RING_CAP) {
  const parts = FOOD_FILTERS.flatMap((f) => [
    `node${f}(around:${radius},${lat},${lng});`,
    `way${f}(around:${radius},${lat},${lng});`,
  ]);
  return `[out:json][timeout:10];(${parts.join("")});out center ${cap};`;
}

const normalName = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * One establishment mapped twice (a point and its building, or a fuel station and
 * its store under the same name) is merged: same name within about 100 m.
 */
export function mergeDuplicates(places: DiscoveredPlace[]): DiscoveredPlace[] {
  const out: DiscoveredPlace[] = [];
  for (const place of places) {
    const twin = out.find(
      (p) =>
        normalName(p.name) === normalName(place.name) &&
        milesBetween(p.lat, p.lng, place.lat, place.lng) <= 0.07,
    );
    if (!twin) {
      out.push({ ...place });
      continue;
    }
    twin.kinds = [...new Set([...twin.kinds, ...place.kinds])];
    twin.website ??= place.website;
    twin.phone ??= place.phone;
    twin.cuisine ??= place.cuisine;
    if (twin.detail === "Nearby" && place.detail !== "Nearby") twin.detail = place.detail;
    const rank = { kitchen: 2, packaged: 1, none: 0 } as const;
    if (rank[place.foodService] > rank[twin.foodService]) twin.foodService = place.foodService;
    if (place.lane === "quick") twin.lane = "quick";
  }
  return out;
}

export function placesFromElements(
  elements: OsmElement[],
  lat: number,
  lng: number,
  chains: ChainHit[],
): DiscoveredPlace[] {
  const seen = new Set<string>();
  const places: DiscoveredPlace[] = [];
  for (const element of elements) {
    const tags = element.tags ?? {};
    if (closed(tags)) continue;
    const name = (tags.name || tags.brand || "").trim();
    const point = coordsOf(element);
    if (!name || !point) continue;
    const kinds = [tags.amenity, tags.shop].filter((kind): kind is string => Boolean(kind));
    const cuisine = inferCuisine(name, kinds, tags.cuisine ?? "");
    const street = [tags["addr:housenumber"], tags["addr:street"], tags["addr:city"]]
      .filter(Boolean)
      .join(" ");
    consider(places, seen, lat, lng, {
      id:
        element.id != null
          ? `osm-${element.type ?? "node"}-${element.id}`
          : `osm-${name}-${point.lat.toFixed(4)}`.replace(/[^A-Za-z0-9:_\-./]/g, ""),
      name,
      lane: laneFor(kinds, cuisine),
      detail: street || "Nearby",
      phone: tags.phone || tags["contact:phone"],
      lat: point.lat,
      lng: point.lng,
      website: tags.website || tags["contact:website"] || tags.url || tags["contact:url"],
      brandWikidata: tags["brand:wikidata"],
      cuisine,
      kinds,
      foodService: foodServiceFor(kinds, cuisine),
      menuSlug: matchChain(name, tags.brand ?? "", chains),
    });
  }
  return mergeDuplicates(places.sort((a, b) => a.miles - b.miles));
}

async function fromMap(lat: number, lng: number, trace?: MapTrace): Promise<DiscoveryResult> {
  const rings = await Promise.all(
    RINGS_METERS.map((radius, i) => overpass(unionQuery(lat, lng, radius), trace, i)),
  );
  if (!rings.some((r) => r.answered)) {
    return {
      places: [],
      provider: "none",
      error: "The map search did not answer. No saved town was substituted.",
    };
  }
  let chains: ChainHit[] = [];
  try {
    chains = await chainIndex();
  } catch {
    chains = [];
  }
  const places = placesFromElements(
    rings.flatMap((r) => r.elements),
    lat,
    lng,
    chains,
  );
  // The outer rings did not answer: nearby results are real but may be incomplete. Said, never hidden.
  const incomplete = !rings[rings.length - 1].answered;
  return {
    places: [...pickLane(places, "quick"), ...pickLane(places, "lunch")],
    provider: "openstreetmap",
    ...(incomplete
      ? { error: "Part of the map search did not answer; farther places may be missing." }
      : {}),
  };
}

const discoveryCache = new Map<string, { at: number; result: DiscoveryResult }>();

const DISCOVERY_TTL_MS = 30 * 60 * 1000;

async function sharedCached(cell: string): Promise<DiscoveryResult | null> {
  try {
    const { getSql } = await import("./db");
    const sql = await getSql();
    const rows = await sql.query<{ result_json: string }>(
      "select result_json from gsg_discovery_cache where cell = $1 and fetched_at > $2",
      [cell, new Date(Date.now() - DISCOVERY_TTL_MS).toISOString()],
    );
    return rows[0] ? (JSON.parse(rows[0].result_json) as DiscoveryResult) : null;
  } catch {
    return null;
  }
}

async function shareResult(cell: string, result: DiscoveryResult) {
  try {
    const { getSql } = await import("./db");
    const sql = await getSql();
    await sql.query(
      `insert into gsg_discovery_cache (cell, result_json, fetched_at) values ($1, $2, now())
       on conflict (cell) do update set result_json = excluded.result_json, fetched_at = now()`,
      [cell, JSON.stringify(result)],
    );
  } catch {
    // The shared cache is an optimization; discovery works without it.
  }
}

/**
 * Nearby food establishments. Answers are shared per ~1 km cell for 30 minutes
 * (in process, then in the database) so an area costs one map query, not one per
 * customer. Distances are recomputed from the customer's own point.
 */
export async function discover(
  lat: number,
  lng: number,
  options: { trace?: MapTrace; fresh?: boolean } = {},
): Promise<DiscoveryResult> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = discoveryCache.get(key);
  if (
    !options.fresh &&
    hit &&
    Date.now() - hit.at < DISCOVERY_TTL_MS &&
    hit.result.places.length > 0
  )
    return fromPoint(hit.result, lat, lng);
  const shared = options.fresh ? null : await sharedCached(key);
  if (shared && shared.places.length > 0) {
    discoveryCache.set(key, { at: Date.now(), result: shared });
    return fromPoint(shared, lat, lng);
  }
  const google = await fromGoogle(lat, lng);
  const result = google ?? (await fromMap(lat, lng, options.trace));
  // Only complete answers are shared; a partial one is returned to this customer and asked again next time.
  if (result.places.length > 0 && !result.error) {
    discoveryCache.set(key, { at: Date.now(), result });
    void shareResult(key, result);
  }
  return result;
}

/** A cached answer seen from a nearby point in the same cell: distances from this point, nearest first. */
function fromPoint(result: DiscoveryResult, lat: number, lng: number): DiscoveryResult {
  const places = result.places
    .map((p) => ({ ...p, miles: Math.round(milesBetween(lat, lng, p.lat, p.lng) * 10) / 10 }))
    .filter((p) => p.miles <= RADIUS_MILES);
  return { ...result, places };
}
