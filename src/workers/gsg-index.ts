import { inferCuisine, type DiscoveredPlace } from "../lib/discovery.ts";
import { hasFresh, indexStats, writeIndexed } from "../lib/index-store.ts";
import { researchPlace } from "../lib/menu-intel.ts";

type OsmElement = {
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

const slots = Math.max(1, Number(process.env.GSG_INDEX_SLOTS || 4));
const limit = Math.max(1, Number(process.env.GSG_INDEX_LIMIT || 25));
// No default area (DISC-09): the operator must name the coordinates to index.
const lat = Number(process.env.GSG_INDEX_LAT);
const lng = Number(process.env.GSG_INDEX_LNG);
if (!process.env.GSG_INDEX_LAT || !process.env.GSG_INDEX_LNG || !Number.isFinite(lat) || !Number.isFinite(lng)) {
  console.error("Set GSG_INDEX_LAT and GSG_INDEX_LNG. There is no default area.");
  process.exit(2);
}

function chainKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function chainIndex() {
  const response = await fetch("https://healthyfastfood.org/api/v1/restaurants", {
    headers: { Accept: "application/json", "User-Agent": "GasStationGains/1.0" },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return [] as { slug: string; key: string }[];
  const data = (await response.json()) as { restaurants?: { name?: string; slug?: string }[] };
  return (data.restaurants ?? [])
    .map((row) => ({ slug: row.slug ?? "", key: chainKey(row.name ?? "") }))
    .filter((row) => row.slug && row.key.length >= 4)
    .sort((a, b) => b.key.length - a.key.length);
}

function matchChain(name: string, index: { slug: string; key: string }[]) {
  const key = chainKey(name);
  for (const chain of index) {
    if (key === chain.key || key.startsWith(`${chain.key} `) || chain.key.startsWith(`${key} `)) return chain.slug;
  }
  return undefined;
}

async function scout(originLat: number, originLng: number): Promise<DiscoveredPlace[]> {
  const query = `[out:json][timeout:25];(node["amenity"="restaurant"](around:8000,${originLat},${originLng});node["amenity"="fast_food"](around:8000,${originLat},${originLng});node["shop"="deli"](around:8000,${originLat},${originLng}););out center ${limit};`;
  const mirrors = ["https://overpass.openstreetmap.fr/api/interpreter", "https://overpass-api.de/api/interpreter"];
  let data: { elements?: OsmElement[] } | null = null;
  for (const mirror of mirrors) {
    try {
      const response = await fetch(mirror, {
        method: "POST",
        headers: { "User-Agent": "GasStationGains/1.0" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) continue;
      const text = await response.text();
      if (!text.trim().startsWith("{")) continue;
      data = JSON.parse(text) as { elements?: OsmElement[] };
      break;
    } catch {
      continue;
    }
  }
  if (!data) throw new Error("Scout map search did not answer");
  const chains = await chainIndex().catch(() => []);
  const places: DiscoveredPlace[] = [];
  for (const element of data.elements ?? []) {
    const tags = element.tags ?? {};
    const name = (tags.name || tags.brand || "").trim();
    const pointLat = element.lat ?? element.center?.lat;
    const pointLng = element.lon ?? element.center?.lon;
    if (!name || pointLat == null || pointLng == null) continue;
    const kinds = [tags.amenity, tags.shop].filter((kind): kind is string => Boolean(kind));
    const cuisine = inferCuisine(name, kinds, tags.cuisine ?? "");
    const lane = kinds.includes("fast_food") ? "quick" : "lunch";
    places.push({
      id: `osm-${element.id ?? name}`,
      name,
      miles: 0,
      lane,
      detail: [tags["addr:housenumber"], tags["addr:street"], tags["addr:city"]].filter(Boolean).join(" ") || "Indexed place",
      phone: tags.phone || tags["contact:phone"],
      lat: pointLat,
      lng: pointLng,
      website: tags.website || tags["contact:website"],
      cuisine,
      kinds,
      foodService: "kitchen",
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${pointLat},${pointLng}`)}`,
      menuSlug: matchChain(name, chains),
    });
  }
  return places;
}

async function runPool(places: DiscoveredPlace[]) {
  let cursor = 0;
  let acquired = 0;
  let failed = 0;
  let firstMs: number | null = null;
  const started = Date.now();
  const worker = async () => {
    while (cursor < places.length) {
      const place = places[cursor];
      cursor += 1;
      const began = Date.now();
      try {
        const result = await researchPlace(place);
        const elapsed = Date.now() - began;
        writeIndexed(place, result, elapsed);
        if (result.orders.length > 0) {
          acquired += 1;
          if (firstMs == null) firstMs = Date.now() - started;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
        writeIndexed(place, { evidence: "INSUFFICIENT", orders: [], note: "No menu tied to this place yet." }, Date.now() - began);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(slots, places.length) }, () => worker()));
  return { attempted: places.length, acquired, failed, firstSuccessMs: firstMs, batchMs: Date.now() - started, slots };
}

const places = (await scout(lat, lng)).filter((place) => !hasFresh(place.id, 14 * 24 * 60 * 60 * 1000)).slice(0, limit);
const report = await runPool(places);
const readStarted = Date.now();
const stats = indexStats();
console.log(JSON.stringify({ ...report, ...stats, cacheReadMs: Date.now() - readStarted, index: process.env.GSG_INDEX_PATH }));
