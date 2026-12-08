const blocked = /tripadvisor|yelp\.|facebook\.|instagram\.|tiktok\.|wikipedia|mapquest|tangeroutlet|roostcafe|yellowpages|reddit\.|google\.com\/maps|bing\.com/i;

function hostScore(url: string, tokens: string[]) {
  const host = url.toLowerCase();
  return tokens.reduce((score, token) => score + (host.includes(token) ? 2 : 0), 0);
}

export async function findPublicSources(name: string, where: string): Promise<string[]> {
  const response = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${name} ${where} menu`)}`, {
    headers: { "User-Agent": "GasStationGains/1.0", Accept: "text/html" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return [];
  const html = await response.text();
  const found = new Set<string>();
  for (const match of html.matchAll(/uddg=([^&"]+)/g)) {
    let url = "";
    try {
      url = decodeURIComponent(match[1]);
    } catch {
      continue;
    }
    if (!/^https?:\/\//i.test(url) || blocked.test(url)) continue;
    found.add(url.split("#")[0]);
  }
  const tokens = name.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3);
  return [...found].sort((a, b) => hostScore(b, tokens) - hostScore(a, tokens)).slice(0, 3);
}

export async function findDirectorySite(name: string, where: string): Promise<string | null> {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${name} ${where}`)}&format=jsonv2&extratags=1&limit=1`,
    {
      headers: { "User-Agent": "GasStationGains/1.0 (menu index)", Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) return null;
  const rows = (await response.json()) as { extratags?: Record<string, string> }[];
  const site = rows[0]?.extratags?.website || rows[0]?.extratags?.["contact:website"] || "";
  return /^https?:\/\//i.test(site) ? site : null;
}