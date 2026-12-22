import { recognizedChain } from "./chains.ts";
import { nonFoodBusiness } from "./classify.ts";
import { nominatimTurn, safeFetchJson } from "./safe-fetch.ts";

const RADIUS_METERS = 9656;
export const RADIUS_MILES = 6;

/**
 * What an establishment offers, from its own directory record (DEC-052): prepared meals
 * ("kitchen": restaurants, fast food, delis), a limited selection (cafes, bakeries), packaged food
 * (convenience stores, supermarkets, pharmacies) or nothing relevant (fuel only). A verified menu
 * for the location always takes precedence: its meals are shown whatever the category says.
 */
export type FoodService = "kitchen" | "limited" | "packaged" | "none";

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
  /** Recognized national chain (GSG's own brand list in chains.ts). Recognition never implies a menu. */
  chainSlug?: string;
  /** Earlier ids of the same establishment (map ids, older directory ids): their saved menus still apply. */
  aliases?: string[];
  /** Found by a name search (DEC-079): opening it adds it to the directory so the area list keeps it. */
  foundBy?: "search";
  mapsUrl: string;
};

export type DiscoveryResult = {
  places: DiscoveredPlace[];
  provider: "google" | "overture" | "openstreetmap" | "none";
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

/**
 * The state of the nearest ZIP centroid, and the distance in miles to the nearest ZIP centroid
 * of another state (how close a state line may be; centroids are approximate).
 */
export async function stateAt(lat: number, lng: number) {
  const index = await zipIndexLoad();
  let best: { state: string; d: number } | null = null;
  const cos = Math.cos((lat * Math.PI) / 180);
  const near: { state: string; d: number }[] = [];
  for (const row of Object.values(index)) {
    const dy = (row[0] - lat) * 69;
    if (Math.abs(dy) > 40) continue;
    const dx = (row[1] - lng) * 69 * cos;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (!best || d < best.d) best = { state: row[3], d };
    if (d <= 40) near.push({ state: row[3], d });
  }
  if (!best) return null;
  const state = best.state;
  const other = near.filter((z) => z.state !== state).reduce((m, z) => Math.min(m, z.d), Infinity);
  return { state, otherStateMiles: other };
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
  // Towns in a covered region come from the directory's own addresses: no geocoder call.
  try {
    const { directoryTown } = await import("./directory.ts");
    const town = await directoryTown(text);
    if (town) return town;
  } catch {
    // No directory (tests, local runs): the geocoder below still answers.
  }
  const cacheKey = text.toLowerCase();
  if (geocoded.has(cacheKey)) return geocoded.get(cacheKey) ?? null;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q=${encodeURIComponent(text)}`;
  await nominatimTurn();
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0 (food lookup)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as { lat?: string; lon?: string; display_name?: string }[];
  const row = rows[0];
  const lat = Number(row?.lat);
  const lng = Number(row?.lon);
  const found =
    Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng, label: row?.display_name || text }
      : null;
  if (geocoded.size > 2000) geocoded.clear();
  geocoded.set(cacheKey, found);
  return found;
}

/** Nominatim answers are cached per instance (usage policy: cache results). */
const geocoded = new Map<string, { lat: number; lng: number; label: string } | null>();

export function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const radius = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const lat1 = (aLat * Math.PI) / 180;
  const lat2 = (bLat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function mapsUrl(lat: number, lng: number, name: string) {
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

const KITCHEN_KINDS = [
  "restaurant",
  "fast_food",
  "deli",
  "cafe",
  "food_court",
  "ice_cream",
  "bakery",
];

/**
 * The directory category is a cuisine hint only for places that are kitchens by category
 * ("thai_restaurant" -> "thai"). Before this rule, "gas_station" became the cuisine "gas" and
 * every fuel stop and shop was classed as a kitchen and researched for a menu (milestone
 * "real meals", 2026-12-11). The name rules of `inferCuisine` still apply to every place.
 */
export function directoryCuisineTag(kinds: string[], category: string | null | undefined) {
  return KITCHEN_KINDS.some((k) => kinds.includes(k)) ? (category ?? "") : "";
}

/**
 * What kind of food service a listed place has, from its kinds and name only. Used again at
 * read time so stored records classified by the earlier rule are corrected without rewriting them.
 */
export function foodServiceOf(place: { name: string; kinds?: string[] }): FoodService {
  return foodServiceFor(place.kinds ?? [], place.name);
}

const MEAL_KINDS = ["restaurant", "fast_food", "deli", "food_court"];
const LIMITED_KINDS = ["cafe", "bakery", "ice_cream"];

function foodServiceFor(kinds: string[], name: string): FoodService {
  if (MEAL_KINDS.some((k) => kinds.includes(k))) return "kitchen";
  // A name that says what is cooked ("... Pizza", "... Grill", "... Bagels") is a kitchen.
  const named = inferCuisine(name, kinds.filter((k) => !LIMITED_KINDS.includes(k)), "");
  if (named) return "kitchen";
  if (LIMITED_KINDS.some((k) => kinds.includes(k))) return "limited";
  if (
    kinds.includes("convenience") ||
    kinds.includes("supermarket") ||
    kinds.includes("greengrocer")
  )
    return "packaged";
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

export async function overpass(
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
  // Each public instance is asked at most once per ring (no retry pass; DEC-044, server usage policies).
  const plan = [...mirrors];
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

function consider(
  places: DiscoveredPlace[],
  seen: Set<string>,
  originLat: number,
  originLng: number,
  place: Omit<DiscoveredPlace, "miles" | "mapsUrl"> & { miles?: number },
  maxMiles = RADIUS_MILES,
) {
  const miles = milesBetween(originLat, originLng, place.lat, place.lng);
  if (miles > maxMiles) return;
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

/** Most extra chain locations one lane list adds beyond its nearest places (DEC-050). */
export const CHAIN_EXTRAS = 16;

/**
 * The nearest location of each recognized chain the list does not already include (DEC-050):
 * in a dense area the nearest 24 places can all sit within a mile, which hid a chain such as
 * Jersey Mike's two miles away. One location per chain, nearest first, capped.
 */
export function withNearestChains(
  picked: DiscoveredPlace[],
  rows: DiscoveredPlace[],
  extra = CHAIN_EXTRAS,
) {
  const chains = new Set(picked.map((place) => place.chainSlug).filter(Boolean));
  const ids = new Set(picked.map((place) => place.id));
  const added: DiscoveredPlace[] = [];
  for (const place of closest(rows, rows.length)) {
    if (added.length >= extra) break;
    if (!place.chainSlug || chains.has(place.chainSlug) || ids.has(place.id)) continue;
    chains.add(place.chainSlug);
    added.push(place);
  }
  return [...picked, ...added];
}

function pickLane(places: DiscoveredPlace[], lane: "quick" | "lunch") {
  const rows = places.filter((place) => place.lane === lane);
  return withNearestChains(pickNearest(rows, lane), rows);
}

function pickNearest(rows: DiscoveredPlace[], lane: "quick" | "lunch") {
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
            foodService: foodServiceFor(kinds, name),
            chainSlug: recognizedChain(name) ?? undefined,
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

/** Drinking venues: food places only when their own record says they serve food. */
export const BAR_KINDS = ["bar", "pub", "nightclub", "biergarten"];

/** Food establishments of every kind: restaurants, cafés, fast food, delis, bakeries, grocery and convenience stores, fuel stations. */
const FOOD_FILTERS = [
  '["amenity"~"^(fuel|fast_food|restaurant|cafe|food_court|ice_cream)$"]',
  '["shop"~"^(convenience|deli|supermarket|bakery|greengrocer)$"]',
  // Bars, lounges and clubs that serve food (DEC-079): a cuisine or food tag says they have a kitchen.
  `["amenity"~"^(${BAR_KINDS.join("|")})$"]["cuisine"]`,
  `["amenity"~"^(${BAR_KINDS.join("|")})$"]["food"="yes"]`,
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

const NAME_NOISE = new Set([
  "the", "and", "of", "restaurant", "restaurante", "bar", "grill", "cafe", "inc", "llc", "corp",
  "nyc", "ny", "lounge", "kitchen",
]);

/** Significant words of a name, plural "s" dropped ("Gianni's Pizza" and "Gianni Pizza" agree). */
function nameWords(name: string) {
  return normalName(name)
    .split(" ")
    .map((w) => (w.length > 3 ? w.replace(/s$/, "") : w))
    .filter((w) => w && !NAME_NOISE.has(w));
}

/**
 * The same establishment in two sources (DEC-079): within about 160 m and the names agree, one
 * containing the other or sharing their first significant word. Used to add only places the
 * directory lacks; a doubtful pair counts as the same place, so nothing is listed twice.
 */
export function sameEstablishment(
  a: { name: string; lat: number; lng: number },
  b: { name: string; lat: number; lng: number },
) {
  if (milesBetween(a.lat, a.lng, b.lat, b.lng) > 0.1) return false;
  const x = nameWords(a.name);
  const y = nameWords(b.name);
  if (!x.length || !y.length) return normalName(a.name) === normalName(b.name);
  const xs = x.join(" ");
  const ys = y.join(" ");
  return xs.includes(ys) || ys.includes(xs) || (x[0].length >= 3 && x[0] === y[0]);
}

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
    const rank = { kitchen: 3, limited: 2, packaged: 1, none: 0 } as const;
    if (rank[place.foodService] > rank[twin.foodService]) twin.foodService = place.foodService;
    if (place.lane === "quick") twin.lane = "quick";
  }
  return out;
}

export function placesFromElements(
  elements: OsmElement[],
  lat: number,
  lng: number,
  maxMiles = RADIUS_MILES,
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
    // A bar, lounge or club whose record lists a cuisine or food is also a restaurant (DEC-079).
    if (
      BAR_KINDS.includes(tags.amenity ?? "") &&
      (tags.cuisine || tags.food === "yes" || tags.kitchen === "yes")
    )
      kinds.push("restaurant");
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
      foodService: foodServiceFor(kinds, name),
      chainSlug: recognizedChain(name, tags.brand ?? "") ?? undefined,
    }, maxMiles);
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
  const places = placesFromElements(
    rings.flatMap((r) => r.elements),
    lat,
    lng,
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

/** A place from any listed source (government lists, DEC-080), built the same way as a directory record. */
export function placeFromRecord(r: {
  id: string;
  name: string;
  lat: number;
  lng: number;
  kinds: string[];
  detail: string;
  phone?: string;
  website?: string;
  cuisineTag?: string;
}) {
  const cuisine = inferCuisine(r.name, r.kinds, r.cuisineTag ?? "");
  return {
    id: r.id,
    name: r.name,
    lane: laneFor(r.kinds, cuisine),
    detail: r.detail,
    phone: r.phone,
    lat: r.lat,
    lng: r.lng,
    website: r.website,
    cuisine,
    kinds: r.kinds,
    foodService: foodServiceFor(r.kinds, r.name),
    chainSlug: recognizedChain(r.name, "") ?? undefined,
  } satisfies Omit<DiscoveredPlace, "miles" | "mapsUrl">;
}

/** A directory record as a discovered place (distance is added by the caller). */
export function directoryPlace(row: import("./directory.ts").DirectoryRow) {
  const kinds = row.kinds.split(",").filter(Boolean);
  const cuisine = inferCuisine(row.name, kinds, directoryCuisineTag(kinds, row.category));
  return {
    id: row.id,
    name: row.name,
    lane: laneFor(kinds, cuisine),
    detail: row.address || "Nearby",
    phone: row.phone ?? undefined,
    lat: row.lat,
    lng: row.lng,
    website: row.website ?? undefined,
    brandWikidata: row.brand_wikidata ?? undefined,
    cuisine,
    kinds,
    foodService: foodServiceFor(kinds, row.name),
    chainSlug: recognizedChain(row.name, row.brand ?? "") ?? undefined,
    ...(row.legacy_ids.length ? { aliases: row.legacy_ids } : {}),
  } satisfies Omit<DiscoveredPlace, "miles" | "mapsUrl">;
}

/**
 * Imported directory inside its coverage (Cycle 2, DEC-047): no public map server involved.
 * Null outside coverage. Near a state line, map places across the line are added when the map
 * answers, and the gap is said when it does not.
 */
export async function fromDirectory(
  lat: number,
  lng: number,
  trace?: MapTrace,
): Promise<DiscoveryResult | null> {
  let coverage: Awaited<ReturnType<typeof import("./directory.ts").directoryCoverage>>;
  let near: typeof import("./directory.ts").directoryNear;
  try {
    const directory = await import("./directory.ts");
    coverage = await directory.directoryCoverage();
    near = directory.directoryNear;
  } catch {
    return null;
  }
  const box = coverage.find(
    (c) => lat >= c.min_lat && lat <= c.max_lat && lng >= c.min_lng && lng <= c.max_lng,
  );
  if (!box) return null;
  const where = await stateAt(lat, lng);
  if (!where || where.state !== box.region) return null;
  const rows = await near(lat, lng, RADIUS_MILES);
  const seen = new Set<string>();
  const found: DiscoveredPlace[] = [];
  for (const row of rows) {
    const place = directoryPlace(row);
    // Records whose names show a non-food business are left out when read (Cycle 3A); none is deleted.
    if (nonFoodBusiness(place.name, place.kinds)) continue;
    consider(found, seen, lat, lng, place);
  }
  let places = mergeDuplicates(found.sort((a, b) => a.miles - b.miles));
  let error: string | undefined;
  // One map search at most per area search, shared by the gap fill and the state-line check.
  let mapSearch: Promise<DiscoveryResult> | null = null;
  const map = () => (mapSearch ??= fromMap(lat, lng, trace));
  // Places the imported directory lacks (new openings, places it never listed), filled in from
  // every other source covering the area, once per area every two weeks (DEC-079, DEC-080).
  const filled = await fillGaps(lat, lng, where.state, places, map);
  if (filled.length) {
    places = mergeDuplicates([...places, ...filled].sort((a, b) => a.miles - b.miles));
  }
  // Only the nearest places are shown. The map is asked for places across a state line only when
  // the line may be nearer than the farthest place shown (ZIP centroids: 1.5 mi margin), and for
  // at most 3 s, so a city near a border is not slowed by public map servers.
  const shown = [...pickLane(places, "quick"), ...pickLane(places, "lunch")];
  const farthest = shown.reduce((m, p) => Math.max(m, p.miles), 0);
  const crossing =
    where.otherStateMiles - 1.5 <
    Math.min(RADIUS_MILES, shown.length >= 30 ? farthest : RADIUS_MILES);
  if (crossing) {
    const answer = await within(map(), 3000, null);
    const across = (answer?.places ?? []).filter(
      (p) =>
        !places.some(
          (d) =>
            d.name.toLowerCase() === p.name.toLowerCase() &&
            milesBetween(d.lat, d.lng, p.lat, p.lng) < 0.15,
        ),
    );
    if (!answer || answer.provider === "none" || answer.error)
      error = `Places across the state line may be missing: GSG's directory covers ${box.region} only and the map search did not answer in time.`;
    places = mergeDuplicates([...places, ...across].sort((a, b) => a.miles - b.miles));
  }
  return {
    places: [...pickLane(places, "quick"), ...pickLane(places, "lunch")],
    provider: "overture",
    ...(error ? { error } : {}),
  };
}

/** The promise's answer, or `fallback` when it takes longer than `ms` (the work itself goes on). */
function within<T, F>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  return Promise.race([promise, new Promise<F>((resolve) => setTimeout(() => resolve(fallback), ms))]);
}

/** How long an area search waits for the gap fill; slower answers are still saved. */
const FILL_WAIT_MS = 2500;
const FILL_EVERY_MS = 14 * 86_400_000;
/** After a source that did not answer, the area is asked again only after an hour. */
const FILL_RETRY_MS = 3_600_000;
/** The fill area: the 0.01-degree cell holding the point (about 0.7 by 0.5 miles), and a margin. */
function fillCellBox(lat: number, lng: number): [number, number, number, number] {
  const a = Math.round(lat * 100) / 100;
  const b = Math.round(lng * 100) / 100;
  return [a - 0.006, b - 0.006, a + 0.006, b + 0.006];
}
const filledCells = new Map<string, number>();

/**
 * Places from another source that no directory record matches (`sameEstablishment`).
 * `directory` must hold every record near the places, not just the shown list.
 */
export function missingFromDirectory(
  directory: { name: string; lat: number; lng: number }[],
  found: DiscoveredPlace[],
) {
  return found.filter((m) => !directory.some((d) => sameEstablishment(d, m)));
}

type FillSource = {
  id: string;
  /** Places the source lists around the point, or null when it did not answer. */
  read: () => Promise<DiscoveredPlace[] | null>;
};

/** Every source that covers this point (DEC-080): OpenStreetMap everywhere, plus government lists. */
async function fillSources(
  lat: number,
  lng: number,
  map: () => Promise<DiscoveryResult>,
): Promise<FillSource[]> {
  const out: FillSource[] = [
    {
      id: "osm",
      read: () => map().then((a) => (a.provider === "none" || a.error ? null : a.places)),
    },
  ];
  const sources = await import("./place-sources.ts");
  for (const source of sources.governmentSourcesAt(lat, lng)) {
    out.push({
      id: source.id,
      read: async () => {
        const answer = await sources.readGovernment(source, { box: fillCellBox(lat, lng) });
        if (!answer.ok) return null;
        return answer.places.map((p) => ({
          ...p,
          miles: Math.round(milesBetween(lat, lng, p.lat, p.lng) * 10) / 10,
          mapsUrl: mapsUrl(p.lat, p.lng, p.name),
        }));
      },
    });
  }
  return out;
}

/**
 * Fills gaps in the imported directory from every other source that covers the area (DEC-079,
 * DEC-080), each once per ~1 km area every two weeks. New places are saved to the directory, so
 * every later search lists them; this search shows them too when they arrive in time. Each run
 * is logged in gsg_source_run (what the source returned, matched and added), so what each source
 * contributes is measured. A source that does not answer changes nothing and is asked again later.
 */
async function fillGaps(
  lat: number,
  lng: number,
  region: string,
  shown: DiscoveredPlace[],
  map: () => Promise<DiscoveryResult>,
): Promise<DiscoveredPlace[]> {
  const area = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  let sql: Awaited<ReturnType<typeof import("./db").getSql>>;
  let due: FillSource[];
  try {
    const { getSql } = await import("./db");
    sql = await getSql();
    const sources = await fillSources(lat, lng, map);
    const keys = sources.map((s) => `fill:${s.id}:${area}`);
    const pending = sources.filter((_, i) => {
      const last = filledCells.get(keys[i]);
      return !(last && Date.now() - last < FILL_EVERY_MS);
    });
    if (pending.length === 0) return [];
    const rows = await sql.query<{ cell: string; fetched_at: string }>(
      "select cell, fetched_at from gsg_discovery_cache where cell = any($1::text[])",
      [pending.map((s) => `fill:${s.id}:${area}`)],
    );
    due = pending.filter((s) => {
      const key = `fill:${s.id}:${area}`;
      const row = rows.find((r) => r.cell === key);
      const at = row ? new Date(row.fetched_at).getTime() : 0;
      if (Date.now() - at < FILL_EVERY_MS) {
        filledCells.set(key, at);
        return false;
      }
      return true;
    });
  } catch {
    return [];
  }
  if (due.length === 0) return [];
  const mark = (key: string, fetchedAt: number, note: object) =>
    sql
      .query(
        `insert into gsg_discovery_cache (cell, result_json, fetched_at) values ($1, $2, $3)
         on conflict (cell) do update set result_json = excluded.result_json, fetched_at = excluded.fetched_at`,
        [key, JSON.stringify(note), new Date(fetchedAt).toISOString()],
      )
      .catch(() => undefined);
  const log = (source: string, checked: number, matched: number, added: number, ok: boolean, ms: number) =>
    sql
      .query(
        `insert into gsg_source_run (source, region, cell, checked, matched, added, ok, ms)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [source, region, area, checked, matched, added, ok, ms],
      )
      .catch(() => undefined);
  const runs = due.map((source) => {
    const key = `fill:${source.id}:${area}`;
    filledCells.set(key, Date.now());
    const started = Date.now();
    const later = async () => {
      const at = Date.now() - FILL_EVERY_MS + FILL_RETRY_MS;
      filledCells.set(key, at);
      await mark(key, at, { failed: true });
      await log(source.id, 0, 0, 0, false, Date.now() - started);
    };
    return source
      .read()
      .then(async (found) => {
        if (!found) {
          await later();
          return [] as DiscoveredPlace[];
        }
        const { addDirectoryPlaces, directoryAround, recordPlaceSources } = await import("./directory.ts");
        const fresh = missingFromDirectory(shown, found);
        const extra = missingFromDirectory(await directoryAround(fresh), fresh);
        if (extra.length) {
          await addDirectoryPlaces(extra, region, source.id);
          await recordPlaceSources(extra.map((p) => p.id), source.id, region);
        }
        await mark(key, Date.now(), { added: extra.map((p) => p.id) });
        await log(source.id, found.length, found.length - extra.length, extra.length, true, Date.now() - started);
        return extra;
      })
      .catch(async () => {
        await later();
        return [] as DiscoveredPlace[];
      });
  });
  // Sources that answer in time are shown in this search; the rest are saved when they arrive.
  const answered = await Promise.all(runs.map((r) => within(r, FILL_WAIT_MS, [] as DiscoveredPlace[])));
  // Two sources adding the same new place in one search: the first one listed is kept.
  return mergeDuplicates(answered.flat());
}

/** Radius read from a government list when there is no imported directory (nearest places first). */
const GOVERNMENT_AREA_MILES = 2.5;

/** A map answer plus the places government lists covering the point add (DEC-080). */
async function withGovernment(result: DiscoveryResult, lat: number, lng: number): Promise<DiscoveryResult> {
  let sources: typeof import("./place-sources.ts");
  try {
    sources = await import("./place-sources.ts");
  } catch {
    return result;
  }
  const covering = sources.governmentSourcesAt(lat, lng);
  if (covering.length === 0) return result;
  const answers = await Promise.all(
    covering.map((source) =>
      within(
        sources
          .readGovernment(source, { box: sources.boxAround(lat, lng, GOVERNMENT_AREA_MILES) })
          .catch(() => ({ ok: false, places: [] })),
        FILL_WAIT_MS,
        { ok: false, places: [] },
      ),
    ),
  );
  const seen = new Set<string>();
  const listed: DiscoveredPlace[] = [];
  for (const answer of answers)
    for (const place of answer.places) consider(listed, seen, lat, lng, place);
  const extra = missingFromDirectory(result.places, mergeDuplicates(listed));
  if (extra.length === 0) return result;
  const all = mergeDuplicates([...result.places, ...extra].sort((a, b) => a.miles - b.miles));
  return {
    ...result,
    // A map that did not answer is still said (result.error); the government places are real either way.
    places: [...pickLane(all, "quick"), ...pickLane(all, "lunch")],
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
  // Inside the imported directory's coverage it is the primary source (DEC-047): one indexed
  // query, so it is not cached; elsewhere the map search and its shared cache are unchanged.
  const directory = await fromDirectory(lat, lng, options.trace);
  if (directory && directory.places.length > 0) return directory;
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
  const mapped = google ?? (await fromMap(lat, lng, options.trace));
  // Outside the imported directory, government lists covering the point add the places the map
  // lacks (DEC-080), so every source works in every state it covers, not only New York.
  const result = await withGovernment(mapped, lat, lng);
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
