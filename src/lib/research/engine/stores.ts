/**
 * Official store directories (OC-6 §1, OC-8; DEC-038).
 *
 * A chain's own sitemaps usually list one page per store ("/locations/pa/media/
 * 123-state-st", "locations.example.com/nj/hoboken/..."). Reading them once per
 * chain gives a shared index of official store pages; a customer's location is
 * then matched to its own store page by state, town and street, and the match is
 * accepted only when the page itself agrees (map coordinates within a short
 * distance, or the same house number and street). The confirmed page then goes
 * through the existing store-page research (identity, state, capabilities and,
 * when it lists them, the store's own menu items). robots.txt is obeyed for every
 * host read; nothing is guessed when the page does not agree.
 */
import { pathAllowed, robotsRules } from "../../robots.ts";
import { stateCode } from "../../chain-rules.ts";
import { robotsSitemaps, sameSite, sitemapLocs } from "./discover.ts";
import type { EngineFetcher } from "./pipeline.ts";

export type StoreUrl = { url: string; state: string | null; tokens: string[] };

const LOCATION_SEGMENT =
  /^(locations?|stores?|restaurants?|store-locator|locator|find-a-[a-z-]+|our-locations|shops?|local)$/i;
const LOCATION_HOST = /^(locations?|stores?|restaurants?|local|find|storelocator|locator)\./i;
const STATE_NAMES =
  /^(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new-hampshire|new-jersey|new-mexico|new-york|north-carolina|north-dakota|ohio|oklahoma|oregon|pennsylvania|rhode-island|south-carolina|south-dakota|tennessee|texas|utah|vermont|virginia|washington|west-virginia|wisconsin|wyoming|district-of-columbia)$/i;

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\.(html?|php|aspx?)$/, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** The store-page facts a URL itself carries, or null when it is not a store page. */
export function storeUrlInfo(url: string, site: string): StoreUrl | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (!sameSite(url, site)) return null;
  const segs = u.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => decodeURIComponent(s).toLowerCase());
  const hostIsDirectory = LOCATION_HOST.test(u.hostname);
  const root = segs.findIndex((s) => LOCATION_SEGMENT.test(s));
  if (!hostIsDirectory && root < 0) return null;
  // A leading country or locale segment ("/locations/us/ak/") is not part of the store's place.
  const rest = (hostIsDirectory ? segs : segs.slice(root + 1)).filter(
    (x, i) => !(i === 0 && /^(us|usa|en-us|united-states)$/.test(x)),
  );
  // A state on its own is a directory index, not a store.
  if (rest.length === 1 && (/^[a-z]{2}$/.test(rest[0]) || STATE_NAMES.test(rest[0]))) return null;
  // A store page sits below the directory root and names something specific
  // (a number or at least two levels: state/town/store).
  if (rest.length === 0 || (rest.length < 2 && !/\d/.test(rest[0]))) return null;
  let state: string | null = null;
  for (const s of rest) {
    const code = /^[a-z]{2}$/.test(s)
      ? stateCode(s.toUpperCase())
      : STATE_NAMES.test(s)
        ? stateCode(s.replace(/-/g, " "))
        : null;
    if (code) {
      state = code;
      break;
    }
  }
  return { url: u.toString(), state, tokens: [...new Set(rest.flatMap(words))].slice(0, 24) };
}

const SITEMAP_HINT = /locat|store|restaurant|local|find|geo|place|shop|page/i;

/**
 * Store pages from the chain's sitemaps: robots.txt sitemaps of the site (any host
 * of the same site), one level of sitemap index, store-like URLs only. Bounded in
 * fetches, URLs and time.
 */
export async function storeDirectory(
  siteUrl: string,
  fetcher: EngineFetcher,
  options: { maxSitemaps?: number; maxUrls?: number; timeBudgetMs?: number } = {},
): Promise<{
  urls: StoreUrl[];
  log: { url: string; status: number | null; stores: number }[];
  robots: number | null;
}> {
  const started = Date.now();
  const budget = options.timeBudgetMs ?? 20_000;
  const maxSitemaps = options.maxSitemaps ?? 8;
  const maxUrls = options.maxUrls ?? 30_000;
  const origin = new URL(siteUrl).origin;
  const rulesByHost = new Map<string, { disallow: string[]; allow: string[] } | null>();
  const root: { robots: Awaited<ReturnType<EngineFetcher>> } = { robots: null };
  const allowed = async (url: string) => {
    const u = new URL(url);
    if (!rulesByHost.has(u.host)) {
      const r = await fetcher(`${u.origin}/robots.txt`);
      // RFC 9309: 401/403, no answer or a server error = closed; other 4xx = no rules.
      rulesByHost.set(
        u.host,
        !r || r.status >= 500 || r.status === 401 || r.status === 403
          ? null
          : r.status >= 400
            ? { disallow: [], allow: [] }
            : robotsRules(r.text),
      );
      if (u.origin === origin) root.robots = r;
    }
    const rules = rulesByHost.get(u.host);
    return Boolean(rules && pathAllowed(rules, u.pathname + u.search));
  };
  const log: { url: string; status: number | null; stores: number }[] = [];
  const found = new Map<string, StoreUrl>();
  if (!(await allowed(`${origin}/`))) return { urls: [], log, robots: root.robots?.status ?? null };
  const queue =
    root.robots && root.robots.status < 400 ? robotsSitemaps(root.robots.text, origin) : [];
  if (queue.length === 0) queue.push(`${origin}/sitemap.xml`);
  const seen = new Set<string>();
  let fetched = 0;
  while (
    queue.length &&
    fetched < maxSitemaps &&
    Date.now() - started < budget &&
    found.size < maxUrls
  ) {
    queue.sort((a, b) => Number(SITEMAP_HINT.test(b)) - Number(SITEMAP_HINT.test(a)));
    const next = queue.shift() as string;
    if (seen.has(next) || !sameSite(next, origin) || /\.gz(\?|$)/i.test(next)) continue;
    seen.add(next);
    if (!(await allowed(next))) continue;
    fetched += 1;
    const sm = await fetcher(next);
    if (!sm || sm.status >= 400 || !sm.text) {
      log.push({ url: next, status: sm?.status ?? null, stores: 0 });
      continue;
    }
    const parsed = sitemapLocs(sm.text);
    // Child sitemaps that look like store directories first; others only if nothing better.
    queue.push(...parsed.sitemaps.filter((s) => !seen.has(s)));
    let stores = 0;
    for (const url of parsed.urls) {
      const info = storeUrlInfo(url, origin);
      if (info && !found.has(info.url)) {
        found.set(info.url, info);
        stores += 1;
        if (found.size >= maxUrls) break;
      }
    }
    log.push({ url: next, status: sm.status, stores });
  }
  return { urls: [...found.values()], log, robots: root.robots?.status ?? null };
}

/** Store URLs most likely to be this location's page: state must agree; town and street words rank. */
export function rankStoreUrls(
  urls: StoreUrl[],
  where: { state: string | null; town?: string; address?: string },
  limit = 3,
): StoreUrl[] {
  const town = words(where.town ?? "");
  const address = words(where.address ?? "");
  const houseNumber = address.find((w) => /^\d+$/.test(w)) ?? null;
  const street = address.filter(
    (w) =>
      !/^\d+$/.test(w) &&
      w.length > 2 &&
      !/^(st|ave|rd|road|street|avenue|blvd|hwy|highway|drive|dr|lane|ln|route|suite)$/.test(w),
  );
  const scored: { u: StoreUrl; score: number }[] = [];
  for (const u of urls) {
    if (where.state && u.state && u.state !== where.state) continue;
    const t = new Set(u.tokens);
    let score = 0;
    if (town.length && town.every((w) => t.has(w))) score += 3;
    if (houseNumber && t.has(houseNumber)) score += 3;
    score += street.filter((w) => t.has(w)).length;
    if (where.state && u.state === where.state) score += 1;
    if (score >= 3) scored.push({ u, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.u.url.length - b.u.url.length)
    .slice(0, limit)
    .map((s) => s.u);
}

/** Coordinates and address a store page states about itself (schema.org or common map data). */
export function storePageFacts(html: string): {
  geo: { lat: number; lng: number } | null;
  text: string;
} {
  let geo: { lat: number; lng: number } | null = null;
  const pairs = [
    /"latitude"\s*:\s*"?(-?\d{1,2}\.\d{3,})"?\s*,\s*"longitude"\s*:\s*"?(-?\d{1,3}\.\d{3,})/i,
    /"lat"\s*:\s*"?(-?\d{1,2}\.\d{3,})"?\s*,\s*"(?:lng|lon|long)"\s*:\s*"?(-?\d{1,3}\.\d{3,})/i,
    /<meta[^>]+(?:place:location:latitude|geo\.position)[^>]+content="(-?\d{1,2}\.\d{3,})[;,\s]*(-?\d{1,3}\.\d{3,})?/i,
  ];
  for (const re of pairs) {
    const m = html.match(re);
    if (m && m[2]) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        geo = { lat, lng };
        break;
      }
    }
  }
  const text = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 200_000);
  return { geo, text };
}

export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Maximum distance between the listed location and the coordinates on its official store page. */
export const STORE_MATCH_MILES = 0.25;

/**
 * Whether an official store page is this location's page: its coordinates are
 * within STORE_MATCH_MILES, or (no coordinates) the page or its official URL shows
 * the same house number and street name as the location's own address. Anything
 * else is not a match.
 */
export function storePageMatches(
  html: string,
  place: { lat: number; lng: number; address?: string },
  pageUrl?: string,
): { match: boolean; method: "geo" | "address" | null; miles: number | null } {
  const facts = storePageFacts(html);
  if (facts.geo) {
    const miles = milesBetween(facts.geo, place);
    return {
      match: miles <= STORE_MATCH_MILES,
      method: miles <= STORE_MATCH_MILES ? "geo" : null,
      miles: Math.round(miles * 100) / 100,
    };
  }
  const address = words(place.address ?? "");
  const house = address.find((w) => /^\d+$/.test(w));
  // The first distinctive street word: not a direction, not a street type.
  const street = address.find(
    (w) =>
      !/^\d+$/.test(w) &&
      w.length > 2 &&
      !/^(north|south|east|west|old|new|the|street|avenue|road|drive|lane|boulevard|highway|route|parkway|pike)$/.test(
        w,
      ),
  );
  if (!house || !street) return { match: false, method: null, miles: null };
  const text = ` ${facts.text.toLowerCase()} `;
  const inText = new RegExp(`\\b${house}\\s+(?:[a-z]{1,5}\\.?\\s+)?${street}\\b`).test(text);
  // The chain's own URL for the page may state the address ("/5205-veterans-parkway/").
  let slug = "";
  try {
    slug = pageUrl ? ` ${words(new URL(pageUrl).pathname).join(" ")} ` : "";
  } catch {
    slug = "";
  }
  const inUrl = new RegExp(` ${house} (?:[a-z]{1,5} )?${street} `).test(slug);
  const ok = inText || inUrl;
  return { match: ok, method: ok ? "address" : null, miles: null };
}
