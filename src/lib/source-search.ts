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