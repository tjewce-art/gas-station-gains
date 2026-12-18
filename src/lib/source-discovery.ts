/**
 * Source discovery and establishment identity (register INT-06, INT-18, DIR-04).
 *
 * A page may be attached to an establishment only when one of these holds:
 * - official-domain: the page is on the website the map provider lists for it;
 * - linked-from-official: the page was linked from a verified official page and names the business;
 * - name-and-locality: the page names the business AND shows its phone, street address or town.
 * A hostname that merely contains a word of the name is only a hint, never proof.
 */
import type { IdentityMethod } from "./order.ts";
import { pageText } from "./menu-extract.ts";
import { nominatimTurn, safeFetchJson, screenUrl } from "./safe-fetch.ts";

/** Directories, review sites, social networks and menu aggregators: never this business's own menu. */
const DENIED =
  /(^|\.)(tripadvisor\.[a-z.]+|yelp\.[a-z.]+|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|wikipedia\.org|mapquest\.com|foursquare\.com|yellowpages\.com|zomato\.com|allmenus\.com|sirved\.com|menuism\.com|menupages\.com|menuweb\.menu|unilocal\.net|restaurantji\.com|menuwithprice\.com|fastfoodmenuprices\.com|roostcafeandbistro\.com|tangeroutlet\.com|google\.[a-z.]+|bing\.com|duckduckgo\.com|opentable\.com|zmenu\.com|menu-world\.com|grubhub\.com|seamless\.com|postmates\.com|slicelife\.com|beyondmenu\.com|menufy\.com\/directory|healthyfastfood\.org)$/i;

/** Third-party marketplaces: a listing there is secondary evidence even when linked by the restaurant. */
const MARKETPLACE =
  /(^|\.)(doordash\.com|ubereats\.com|grubhub\.com|seamless\.com|postmates\.com|slicelife\.com|caviar\.com)$/i;

/** The restaurant's own ordering systems (accounts the business controls). */
const OWN_ORDERING =
  /(^|\.)(toasttab\.com|toast\.app|chownow\.com|square\.site|squareup\.com|olo\.com|clover\.com|menufy\.com|spoton\.com|popmenu\.com|bentobox\.com|order\.online|orderexperience\.net|hungerrush\.com|owner\.com)$/i;

const GENERIC =
  /^(restaurant|restaurants|grill|cafe|diner|kitchen|pizza|pizzeria|deli|house|street|food|foods|chicken|burger|burgers|bar|the|and|bagel|bagels|cafe|market|express|shop|place|eatery|co|inc|llc|of|ny|nyc)$/i;

function hostOf(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function deniedHost(url: string) {
  const host = hostOf(url);
  return !host || DENIED.test(host);
}

export function isMarketplace(url: string) {
  return MARKETPLACE.test(hostOf(url));
}

export function isOwnOrdering(url: string) {
  return OWN_ORDERING.test(hostOf(url));
}

/** Same registrable site (www and subdomains of the official host count). */
export function sameSite(url: string, official: string | null | undefined) {
  if (!official) return false;
  const a = hostOf(url);
  const b = hostOf(official);
  if (!a || !b) return false;
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

export function nameTokens(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !GENERIC.test(token));
}

/** Cheap pre-filter for search results: not denied, and the host carries a distinctive word of the name. */
export function hostHintsName(url: string, name: string) {
  if (deniedHost(url)) return false;
  const flat = hostOf(url).replace(/[^a-z0-9]/g, "");
  const tokens = nameTokens(name);
  return tokens.length > 0 && tokens.some((token) => flat.includes(token));
}

function digits(value: string | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

export type PlaceIdentity = {
  name: string;
  detail: string;
  phone?: string;
  website?: string;
  town?: string;
};

/** True when the page text names this business. Generic-only names need a phone match instead. */
export function pageNamesBusiness(text: string, name: string) {
  const hay = text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "");
  const tokens = nameTokens(name);
  if (tokens.length === 0) return false;
  return tokens.every((token) => hay.includes(token));
}

/** True when the page shows the business's phone or street address (no town fallback). */
export function pageShowsAddress(text: string, place: PlaceIdentity) {
  return pageShowsLocality(text, place, false);
}

/** True when the page shows the business's phone, street address or (if allowed) town. */
export function pageShowsLocality(text: string, place: PlaceIdentity, allowTown = true) {
  const phone = digits(place.phone).slice(-10);
  if (phone.length === 10) {
    const flat = digits(text);
    if (flat.includes(phone) || flat.includes(phone.slice(-7))) return true;
  }
  const hay = text.toLowerCase();
  const street = place.detail.match(
    /^(\d+[a-z]?)\s+([a-z0-9 .]+?)(?:\s+(?:st|street|ave|avenue|rd|road|blvd|hwy|highway|ln|lane|dr|drive|pl|place|pkwy|way|tpke|turnpike)\b|$)/i,
  );
  if (
    street &&
    hay.includes(street[1].toLowerCase()) &&
    hay.includes(street[2].trim().split(" ")[0].toLowerCase())
  )
    return true;
  const town = (place.town ?? "").trim().toLowerCase();
  if (
    allowTown &&
    town.length >= 3 &&
    new RegExp(`\\b${town.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(hay)
  )
    return true;
  return false;
}

/**
 * Decides how (and whether) a fetched page is tied to the establishment.
 * `linkedFromOfficial` is true only for pages linked from a page already verified as official.
 */
export function verifyIdentity(
  url: string,
  html: string,
  place: PlaceIdentity,
  linkedFromOfficial = false,
): IdentityMethod | null {
  if (!screenUrl(url)) return null;
  if (sameSite(url, place.website) && !deniedHost(url)) return "official-domain";
  // Directories and marketplaces are never tied to an establishment automatically (DEC-044).
  if (DENIED.test(hostOf(url)) || MARKETPLACE.test(hostOf(url))) return null;
  const text = pageText(html);
  if (!pageNamesBusiness(text, place.name)) return null;
  if (linkedFromOfficial && (isOwnOrdering(url) || /\.pdf(\?|$)/i.test(url)))
    return "linked-from-official";
  return pageShowsLocality(text, place) ? "name-and-locality" : null;
}

const towns = new Map<string, { town: string; state: string }>();

/** Town and state for the establishment's coordinates (used for search queries and locality checks). */
export async function placeWhere(lat: number, lng: number, detail: string) {
  const tagged = detail.match(/,\s*([A-Za-z][A-Za-z .]+)$/);
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const saved = towns.get(key);
  if (saved) return saved;
  try {
    await nominatimTurn();
    const { data } = await safeFetchJson<{
      address?: { town?: string; village?: string; city?: string; hamlet?: string; state?: string };
    }>(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`, {
      timeoutMs: 6000,
    });
    const where = {
      town:
        data?.address?.city ||
        data?.address?.town ||
        data?.address?.village ||
        data?.address?.hamlet ||
        "",
      state: data?.address?.state || tagged?.[1] || "",
    };
    towns.set(key, where);
    return where;
  } catch {
    const where = { town: "", state: tagged?.[1] || "" };
    towns.set(key, where);
    return where;
  }
}

const brandSites = new Map<string, string | null>();

/** The brand's official website (Wikidata P856) for a map-tagged brand id. Free, keyless, cached. */
export async function brandSite(qid: string | undefined): Promise<string | null> {
  if (!qid || !/^Q\d{1,10}$/.test(qid)) return null;
  if (brandSites.has(qid)) return brandSites.get(qid) ?? null;
  let site: string | null = null;
  try {
    const { data } = await safeFetchJson<{
      claims?: { P856?: { mainsnak?: { datavalue?: { value?: string } } }[] };
    }>(
      `https://www.wikidata.org/w/api.php?action=wbgetclaims&entity=${qid}&property=P856&format=json`,
      { timeoutMs: 4000 },
    );
    const value = data?.claims?.P856?.[0]?.mainsnak?.datavalue?.value;
    site = value && screenUrl(value) && !deniedHost(value) ? value : null;
  } catch {
    site = null;
  }
  if (brandSites.size > 2000) brandSites.clear();
  brandSites.set(qid, site);
  return site;
}

/** Likely own domains for a business name (compact and hyphenated .com). Candidates only. */
export function guessedDomains(name: string): string[] {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (nameTokens(name).length === 0) return [];
  const bare = words[0] === "the" ? words.slice(1) : words;
  const labels = [bare.join(""), bare.join("-"), words.join("")].filter(
    (label) => label.length >= 5 && label.length <= 40,
  );
  return [...new Set(labels)].slice(0, 3).map((label) => `https://${label}.com/`);
}

/** Distinctive words of a road name ("North Main Street" -> ["main"]). */
export function roadWords(road: string | undefined) {
  return (road ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        !/^(street|st|avenue|ave|road|rd|boulevard|blvd|highway|hwy|lane|ln|drive|dr|place|pl|parkway|pkwy|way|north|south|east|west|the|route|court|ct|circle|terrace)$/.test(
          w,
        ),
    );
}

export type SiteFinding = {
  url: string | null;
  how: "brand-wikidata" | "domain-check" | null;
  tried: string[];
};

/**
 * Finds the establishment's own website when the map lists none (DEC-043), without search
 * engine scraping: (1) the brand's official site from Wikidata when the map tags a brand id;
 * (2) likely domains from the name, accepted only when the page names the business AND shows
 * its phone or street address. A town match alone is not enough for a guessed domain.
 */
export async function findOwnSite(
  place: PlaceIdentity & { brandWikidata?: string; road?: string },
  fetchHtml: (url: string) => Promise<{ url: string; html: string } | null>,
): Promise<SiteFinding> {
  const tried: string[] = [];
  const brand = await brandSite(place.brandWikidata);
  if (brand) return { url: brand, how: "brand-wikidata", tried: [brand] };
  const road = roadWords(place.road);
  const town = (place.town ?? "").trim().toLowerCase();
  const townAndRoad = road.length > 0 && town.length >= 3;
  if (!digits(place.phone) && !/^\d/.test(place.detail) && !townAndRoad)
    return { url: null, how: null, tried };
  const guesses = guessedDomains(place.name);
  tried.push(...guesses);
  const pages = await Promise.all(guesses.map((url) => fetchHtml(url).catch(() => null)));
  for (const page of pages) {
    if (!page || deniedHost(page.url)) continue;
    const text = pageText(page.html);
    if (!pageNamesBusiness(text, place.name)) continue;
    const hay = text.toLowerCase();
    const onRoad =
      townAndRoad &&
      hay.includes(town) &&
      road.every((word) => new RegExp(`\\b${word}\\b`).test(hay));
    if (pageShowsAddress(text, place) || onRoad)
      return { url: page.url, how: "domain-check", tried };
  }
  return { url: null, how: null, tried };
}

const addresses = new Map<
  string,
  { town: string; state: string; street: string | null; road?: string | null }
>();

/**
 * Street address at exact coordinates (store matching only; never shown). Cached
 * per ~1 m position, unlike placeWhere's town-level cache, so one place's street
 * is never reused for another.
 */
export async function placeAddress(lat: number, lng: number) {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const saved = addresses.get(key);
  if (saved) return saved;
  let found = { town: "", state: "", street: null as string | null, road: null as string | null };
  try {
    await nominatimTurn();
    const { data } = await safeFetchJson<{
      address?: {
        town?: string;
        village?: string;
        city?: string;
        hamlet?: string;
        state?: string;
        house_number?: string;
        road?: string;
      };
    }>(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=18`, {
      timeoutMs: 6000,
    });
    const a = data?.address;
    found = {
      town: a?.city || a?.town || a?.village || a?.hamlet || "",
      state: a?.state || "",
      street: a?.house_number && a?.road ? `${a.house_number} ${a.road}` : null,
      road: a?.road || null,
    };
  } catch {
    /* unknown */
  }
  if (addresses.size > 5000) addresses.clear();
  addresses.set(key, found);
  return found;
}
