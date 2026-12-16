/**
 * Source discovery for any food establishment's website (OC-8 §2; DEC-037).
 *
 * Never assumes a fixed path: candidates come from the site's own links (anchor
 * text and URL), its sitemaps (robots.txt `Sitemap:` lines, /sitemap.xml and one
 * level of sitemap indexes) and previously verified intelligence. Common paths
 * are only a last, low-scored fallback. Only the establishment's own site (same
 * registrable domain) is followed here; third-party sources are separate.
 */
export type SourceKind = "menu" | "nutrition" | "pdf" | "location" | "order" | "home";
export type Candidate = {
  url: string;
  kind: SourceKind;
  score: number;
  /** "document": a nutrition PDF the site links to on another host (its CDN; DEC-063). */
  from: "intel" | "link" | "sitemap" | "fallback" | "home" | "document";
  text?: string;
};

const MENU_TEXT =
  /\b(menus?|our menu|food|eat|full menu|view menu|see menu|order online|dine|lunch|dinner|breakfast|specials|catering menu|drinks?)\b/i;
const MENU_PATH =
  /(^|[/_-])(menus?|food|our-menu|full-menu|eats?|dining|order|ordering|products?|items?)([/_.-]|$)/i;
const NUTRITION = /nutrition|nutritional|allergen|calorie|ingredients/i;
const LOCATION = /\/(locations?|stores?|restaurants?|find-a|store-locator|locator)(\/|$)/i;
const SKIP_PATH =
  /\/(careers?|jobs|privacy|terms|legal|accessibility|cookie|press|press-releases?|news|newsroom|stories|articles?|media|blog|sustainability|foundation|community|investors?|franchis\w*|gift-?cards?|login|sign-?in|account|cart|checkout|contact|about|faq|help|rewards?|app)(\/|$)|\.(jpg|jpeg|png|gif|svg|webp|css|js|ico|mp4|zip)(\?|$)/i;

/** Registrable-domain approximation: the last two labels (three for common SLDs like co.uk). */
export function siteKey(host: string) {
  const labels = host
    .toLowerCase()
    .replace(/^www\./, "")
    .split(".");
  const n =
    labels.length >= 3 &&
    /^(co|com|org|net)$/.test(labels[labels.length - 2]) &&
    labels[labels.length - 1].length === 2
      ? 3
      : 2;
  return labels.slice(-n).join(".");
}

export function sameSite(a: string, b: string) {
  try {
    return siteKey(new URL(a).hostname) === siteKey(new URL(b).hostname);
  } catch {
    return false;
  }
}

function absolute(href: string, base: string) {
  try {
    const url = new URL(href.replace(/&amp;/g, "&"), base);
    if (!/^https?:$/.test(url.protocol)) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function textOf(fragment: string) {
  return fragment
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Classifies one same-site URL (with optional anchor text) into a source kind and score. */
export function classify(url: string, text = ""): { kind: SourceKind; score: number } | null {
  let path = "";
  try {
    path = decodeURIComponent(new URL(url).pathname).toLowerCase();
  } catch {
    return null;
  }
  if (SKIP_PATH.test(path) || /(^|[/-])(terms|policy|policies)([/-]|$)/.test(path)) return null;
  const segments = path.split("/").filter(Boolean);
  const last = segments[segments.length - 1] ?? "";
  // Generic penalties: article-like slugs, single-ingredient pages and non-English
  // locale copies are rarely the menu itself.
  let penalty = 0;
  if (last.split("-").length >= 6) penalty += 0.3;
  if (segments.some((g) => /^ingredients?$/.test(g)) && segments.length > 1) penalty += 0.35;
  if (/^(es|fr|de|it|pt|zh|ja|ko)([-_][a-z]{2})?$/.test(segments[0] ?? "")) penalty += 0.25;
  const isPdf = /\.pdf$/i.test(path);
  const nutrition = NUTRITION.test(path) || NUTRITION.test(text);
  if (isPdf)
    return {
      kind: "pdf",
      score: (nutrition || MENU_PATH.test(path) || MENU_TEXT.test(text) ? 0.85 : 0.4) - penalty,
    };
  if (nutrition)
    return { kind: "nutrition", score: 0.8 - penalty - Math.max(0, segments.length - 2) * 0.1 };
  const menuText = MENU_TEXT.test(text);
  const menuPath = MENU_PATH.test(path);
  if (menuText || menuPath) {
    // Deeper menu paths (a category or item list) are slightly less central than the menu root.
    const depth = path.split("/").filter(Boolean).length;
    return {
      kind: /order/.test(path) && !/menu/.test(path) ? "order" : "menu",
      score: (menuText ? 0.5 : 0) + (menuPath ? 0.4 : 0) - Math.max(0, depth - 2) * 0.05 - penalty,
    };
  }
  if (LOCATION.test(path)) return { kind: "location", score: 0.3 };
  return null;
}

/** Candidates from a page's own links. */
export function linkCandidates(html: string, pageUrl: string): Candidate[] {
  const out = new Map<string, Candidate>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const url = absolute(m[1], pageUrl);
    if (!url || !sameSite(url, pageUrl)) continue;
    const text = textOf(m[2]) || (m[0].match(/aria-label=["']([^"']+)["']/i)?.[1] ?? "");
    const c = classify(url, text);
    if (!c) continue;
    const prior = out.get(url);
    if (!prior || prior.score < c.score)
      out.set(url, { url, kind: c.kind, score: c.score, from: "link", text });
  }
  // Links inside embedded data (JS-rendered navigation often lists them as strings).
  for (const m of html.matchAll(
    /"(?:href|url|path|link|slug)"\s*:\s*"(\/[a-z0-9/_.-]{2,120}|https?:\/\/[^"\s]{4,200})"/gi,
  )) {
    const url = absolute(m[1].replace(/\\\//g, "/"), pageUrl);
    if (!url || !sameSite(url, pageUrl) || out.has(url)) continue;
    const c = classify(url);
    if (c) out.set(url, { url, kind: c.kind, score: c.score - 0.1, from: "link" });
  }
  return [...out.values()];
}

/**
 * Nutrition, allergen and menu documents named anywhere in a fetched page: scripts, escaped JSON
 * and data attributes included, which JS-rendered sites use instead of links (DEC-052). Only the
 * site's own documents (same registrable domain) are returned.
 */
export function documentCandidates(text: string, pageUrl: string): Candidate[] {
  const out = new Map<string, Candidate>();
  const plain = text.replace(/\\u002[fF]/g, "/").replace(/\\\//g, "/");
  for (const m of plain.matchAll(/(?:https?:\/\/[a-z0-9.-]+)?\/[^\s"'<>()\\]{2,200}/gi)) {
    const raw = m[0];
    if (!/\.pdf(\?|$)|nutrition|allergen|calorie/i.test(raw)) continue;
    const url = absolute(raw, pageUrl);
    if (!url || out.has(url)) continue;
    if (!sameSite(url, pageUrl)) {
      if (linkedNutritionDocument(url)) out.set(url, { url, kind: "pdf", score: 0.9, from: "document" });
      continue;
    }
    const c = classify(url);
    if (c && (c.kind === "pdf" || c.kind === "nutrition"))
      out.set(url, { url, kind: c.kind, score: c.score - 0.05, from: "link" });
  }
  return [...out.values()].slice(0, 20);
}

/** A nutrition, allergen or calorie PDF on another host (only ever followed from an official page). */
export function linkedNutritionDocument(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const file = decodeURIComponent(u.pathname).toLowerCase();
    return /\.pdf$/.test(file) && /nutrition|nutritional|allergen|calorie/.test(file.split("/").pop() ?? "");
  } catch {
    return false;
  }
}

/** `Sitemap:` lines from robots.txt. */
export function robotsSitemaps(robots: string, base: string) {
  return [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)]
    .map((m) => absolute(m[1], base))
    .filter((u): u is string => Boolean(u))
    .slice(0, 5);
}

/** `<loc>` entries of a sitemap or sitemap index. */
export function sitemapLocs(xml: string): { urls: string[]; sitemaps: string[] } {
  const isIndex = /<sitemapindex/i.test(xml);
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) =>
    m[1].replace(/&amp;/g, "&"),
  );
  return isIndex ? { urls: [], sitemaps: locs } : { urls: locs, sitemaps: [] };
}

const ITEM_LEAF = /(sandwich|burger|egg|chicken|wrap|bowl|burrito|taco|sub|melt|biscuit|bagel|steak|turkey|ham|bacon|sausage|salad|pizza)/i;

/** Candidates from sitemap URLs (menu, nutrition and PDF entries only; capped). */
export function sitemapCandidates(urls: string[], site: string): Candidate[] {
  const out: Candidate[] = [];
  for (const url of urls) {
    if (!sameSite(url, site)) continue;
    const c = classify(url);
    if (c && c.kind !== "location")
      out.push({ url, kind: c.kind, score: c.score - 0.05, from: "sitemap" });
  }
  // Prefer short menu roots over thousands of item pages.
  out.sort((a, b) => b.score - a.score || a.url.length - b.url.length);
  const ranked = rankCandidates(out, new Map(), 25);
  // Plus two food item pages: chains put per-item nutrition and the link to their nutrition guide
  // on item pages (Dunkin', DEC-063), which category pages do not carry.
  const depth = (u: string) => new URL(u).pathname.split("/").filter(Boolean).length;
  const menuPages = out.filter((c) => c.kind === "menu");
  const deepest = Math.max(0, ...menuPages.map((c) => depth(c.url)));
  const leaves = menuPages
    .filter((c) => deepest >= 3 && depth(c.url) === deepest)
    .filter((c) => ITEM_LEAF.test(new URL(c.url).pathname.split("/").filter(Boolean).pop() ?? ""))
    .slice(0, 2)
    .map((c) => ({ ...c, score: 0.82 }));
  return [...leaves, ...ranked.filter((c) => !leaves.some((l) => l.url === c.url))];
}

/** Last-resort guesses, scored below anything the site itself points to. */
export function fallbackCandidates(origin: string): Candidate[] {
  return ["/menu", "/menus", "/our-menu", "/food", "/nutrition"].map(
    (p, i) =>
      ({
        url: new URL(p, origin).toString(),
        kind: p === "/nutrition" ? "nutrition" : "menu",
        score: 0.2 - i * 0.01,
        from: "fallback",
      }) as Candidate,
  );
}

/** Merge and rank candidates; intelligence about past outcomes adjusts the score. */
export function rankCandidates(
  all: Candidate[],
  intel: Map<string, { successes: number; failures: number }> = new Map(),
  limit = 12,
): Candidate[] {
  const best = new Map<string, Candidate>();
  for (const c of all) {
    const key = c.url.replace(/\/+$/, "").replace(/^https?:\/\/www\./, "https://");
    const record = intel.get(c.url);
    const adjusted = record
      ? c.score + Math.min(record.successes, 5) * 0.2 - Math.min(record.failures, 5) * 0.15
      : c.score;
    const prior = best.get(key);
    if (!prior || prior.score < adjusted) best.set(key, { ...c, score: adjusted });
  }
  // At most a few siblings of one parent path (item, store or ingredient pages
  // that differ only in their last segment); proven sources are never capped.
  const perParent = new Map<string, number>();
  const out: Candidate[] = [];
  for (const c of [...best.values()].sort((a, b) => b.score - a.score)) {
    let parent: string | null = null;
    try {
      const u = new URL(c.url);
      const segs = u.pathname.split("/").filter(Boolean);
      // Top-level pages (/menu, /nutrition, ...) are distinct sources, not siblings.
      if (segs.length >= 2) parent = u.hostname + "/" + segs.slice(0, -1).join("/");
    } catch {
      /* not capped */
    }
    const n = parent ? (perParent.get(parent) ?? 0) : 0;
    if (parent && c.from !== "intel" && n >= MAX_SIBLINGS) continue;
    if (parent) perParent.set(parent, n + 1);
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

/** Sibling pages of one parent tried per research run. */
export const MAX_SIBLINGS = 3;
