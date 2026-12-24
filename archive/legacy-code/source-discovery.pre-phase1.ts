const DENIED = /tripadvisor\.|yelp\.com|tangeroutlet\.|roostcafe|facebook\.com|instagram\.com|tiktok\.com|wikipedia\.org|mapquest\.|foursquare\.|yellowpages\.|zomato\.|allmenus\.|sirved\.|menuism\./i;
const GENERIC = /^(restaurant|grill|cafe|diner|kitchen|pizza|deli|house|street|food|chicken|burger|burgers|bar|the|and)$/i;

export function deniedHost(url: string) {
  try {
    return DENIED.test(new URL(url).hostname);
  } catch {
    return true;
  }
}

export function ownedSource(url: string, name: string, official?: string | null) {
  if (deniedHost(url)) return false;
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return false;
  }
  if (official) {
    try {
      if (new URL(official).hostname.toLowerCase().replace(/^www\./, "") === host) return true;
    } catch {
      // The stored website is not a usable address. The host still has to match the name.
    }
  }
  const tokens = name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !GENERIC.test(token));
  const flat = host.replace(/[^a-z0-9]/g, "");
  return tokens.some((token) => flat.includes(token));
}

const towns = new Map<string, { town: string; state: string }>();

export async function placeWhere(lat: number, lng: number, detail: string) {
  const tagged = detail.match(/,\s*([A-Za-z][A-Za-z .]+)$/);
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const saved = towns.get(key);
  if (saved) return saved;
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { "User-Agent": "GasStationGains/1.0 (menu-index)", Accept: "application/json" }, signal: AbortSignal.timeout(8000) },
    );
    const data = (await response.json()) as { address?: { town?: string; village?: string; city?: string; hamlet?: string; state?: string } };
    const where = {
      town: data.address?.city || data.address?.town || data.address?.village || data.address?.hamlet || "",
      state: data.address?.state || tagged?.[1] || "",
    };
    towns.set(key, where);
    return where;
  } catch {
    const where = { town: "", state: tagged?.[1] || "" };
    towns.set(key, where);
    return where;
  }
}

export async function discoverMenuUrls(place: { name: string; detail: string; lat: number; lng: number }) {
  const where = await placeWhere(place.lat, place.lng, place.detail);
  const query = `"${place.name}" ${where.town} ${where.state} menu`.replace(/\s+/g, " ").trim();
  try {
    const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { "User-Agent": "Mozilla/5.0", Accept: "text/html" },
      signal: AbortSignal.timeout(6000),
    });
    const html = await response.text();
    const urls = [...html.matchAll(/uddg=([^&"]+)/g)]
      .map((match) => {
        try {
          return decodeURIComponent(match[1]);
        } catch {
          return "";
        }
      })
      .filter((url) => /^https?:/i.test(url) && ownedSource(url, place.name));
    return { urls: [...new Set(urls)].slice(0, 4), town: `${where.town} ${where.state}`.trim(), status: response.status, query };
  } catch {
    return { urls: [] as string[], town: `${where.town} ${where.state}`.trim(), status: 0, query };
  }
}
