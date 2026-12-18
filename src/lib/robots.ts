/**
 * robots.txt compliance (OC-7 §15: do not bypass access restrictions). Research
 * reads a page only when the site's robots.txt does not disallow its path for all
 * agents ("User-agent: *") or for GSG's own agent name. Rules are cached per host
 * for 12 hours. A robots.txt that cannot be fetched (404, network) allows reading,
 * as the standard specifies; a 401/403 on robots.txt itself is treated as "disallow all".
 */
export const GSG_AGENT = "GasStationGainsResearch"; // product token of the User-Agent sent by safe-fetch.ts

/** Disallow rules that apply to us, from a robots.txt body. */
export function robotsRules(robots: string, agent = GSG_AGENT) {
  const groups: { agents: string[]; disallow: string[]; allow: string[] }[] = [];
  let current: { agents: string[]; disallow: string[]; allow: string[] } | null = null;
  let lastWasAgent = false;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], disallow: [], allow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "disallow" && value) current.disallow.push(value);
    if (key === "allow" && value) current.allow.push(value);
  }
  const mine = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return { disallow: chosen.flatMap((g) => g.disallow), allow: chosen.flatMap((g) => g.allow) };
}

function matches(path: string, rule: string) {
  const anchored = rule.endsWith("$");
  const body = (anchored ? rule.slice(0, -1) : rule).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

/** Longest matching rule wins; Allow wins ties (RFC 9309). */
export function pathAllowed(rules: { disallow: string[]; allow: string[] }, path: string) {
  let best = -1;
  let allowed = true;
  for (const rule of rules.disallow) if (matches(path, rule) && rule.length > best) { best = rule.length; allowed = false; }
  for (const rule of rules.allow) if (matches(path, rule) && rule.length >= best) { best = rule.length; allowed = true; }
  return allowed;
}

/** For reporting: which of these paths are disallowed. */
export function robotsDisallows(robots: string, paths: string[]) {
  const rules = robotsRules(robots);
  return paths.filter((p) => !pathAllowed(rules, p));
}

type Fetch = (url: string) => Promise<{ status: number; text: string } | null>;
const cache = ((globalThis as { __gsgRobots__?: Map<string, { at: number; rules: { disallow: string[]; allow: string[] } }> }).__gsgRobots__ ??= new Map());

/** Whether research may read this URL. */
export async function robotsAllow(url: string, fetcher: Fetch, now = Date.now()) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const host = parsed.host.toLowerCase();
  let entry = cache.get(host);
  if (!entry || now - entry.at > 12 * 60 * 60 * 1000) {
    const res = await fetcher(`${parsed.protocol}//${host}/robots.txt`).catch(() => null);
    const rules = !res || res.status === 404 || res.status >= 500 ? { disallow: [], allow: [] } : res.status === 401 || res.status === 403 ? { disallow: ["/"], allow: [] } : res.status < 400 ? robotsRules(res.text) : { disallow: [], allow: [] };
    entry = { at: now, rules };
    cache.set(host, entry);
  }
  return pathAllowed(entry.rules, parsed.pathname + parsed.search);
}

export function clearRobotsCache() {
  cache.clear();
}
