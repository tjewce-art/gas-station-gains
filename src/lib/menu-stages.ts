/**
 * Deterministic staged menu research for one establishment (research spec §2).
 * No AI calls (register AI-02). Every fetch goes through safeFetch (SEC-02).
 *
 * Two branches start together so the first real item arrives quickly:
 *  - website: the listed website, its menu paths, and its linked ordering pages / PDFs;
 *  - search: a web search for the establishment's own menu pages.
 * A page contributes items only after verifyIdentity ties it to this establishment.
 */
import type { Evidence, IdentityMethod, Order } from "./order.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import { extractDishes, type FoundDish } from "./menu-extract.ts";
import type { EngineItem } from "./research/engine/structured.ts";
import { robotsAllow } from "./robots.ts";
import { safeFetch, screenUrl } from "./safe-fetch.ts";
import { deniedHost, findOwnSite, isMarketplace, placeAddress, isOwnOrdering, placeWhere, verifyIdentity } from "./source-discovery.ts";

export type StageLog = {
  stage: string;
  ms: number;
  ok: boolean;
  detail: string;
};

export type StagedResult = {
  evidence: Evidence;
  orders: Order[];
  note: string;
  sourceUrl?: string;
  log: StageLog[];
};

export type Page = { url: string; status: number; ms: number; html: string; linkedFromOfficial: boolean };

/** Kept for callers that only need a screened URL string. */
export function safeHttpUrl(raw: string | undefined): string | null {
  return screenUrl(raw)?.toString() ?? null;
}

function pdfToText(raw: string) {
  const lines: string[] = [];
  const pattern = /\((?:\\\)|[^)]){3,80}\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw))) {
    const text = match[0]
      .slice(1, -1)
      .replace(/\\n/g, " ")
      .replace(/\\(.)/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
    if (/[A-Za-z]{3}/.test(text)) lines.push(`<p>${text.replace(/[<>]/g, "")}</p>`);
  }
  return lines.join("\n");
}

async function fetchPage(url: string, linkedFromOfficial: boolean, log: StageLog[]): Promise<Page | null> {
  const started = Date.now();
  try {
    const allowed = await robotsAllow(url, (u) => safeFetch(u, { timeoutMs: 4000, accept: "text/plain,*/*;q=0.1" }).catch(() => null));
    if (!allowed) {
      log.push({ stage: "fetch", ms: Date.now() - started, ok: false, detail: `${url} disallowed by robots.txt (not read)` });
      return null;
    }
    const response = await safeFetch(url);
    const isPdf = /pdf/i.test(response.contentType) || /\.pdf(\?|$)/i.test(response.url);
    const html = response.ok ? (isPdf ? pdfToText(response.text) : response.text) : "";
    if (/just a moment|security checkpoint|captcha/i.test(html.slice(0, 5000))) {
      log.push({ stage: "fetch", ms: Date.now() - started, ok: false, detail: `${url} bot check (not bypassed)` });
      return null;
    }
    return { url: response.url, status: response.status, ms: Date.now() - started, html, linkedFromOfficial };
  } catch (error) {
    log.push({ stage: "fetch", ms: Date.now() - started, ok: false, detail: `${url} ${error instanceof Error ? error.message : "failed"}` });
    return null;
  }
}

function linkedPages(html: string, base: string) {
  const order: string[] = [];
  const pdf: string[] = [];
  for (const match of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    let absolute = "";
    try {
      absolute = new URL(match[1], base).toString();
    } catch {
      continue;
    }
    const safe = safeHttpUrl(absolute);
    if (!safe) continue;
    if (/\.pdf(\?|$)/i.test(safe)) pdf.push(safe);
    else if (isOwnOrdering(safe) || isMarketplace(safe) || /\/order(?:-online)?\b|online-order/i.test(safe)) order.push(safe);
  }
  return { order: [...new Set(order)].slice(0, 4), pdf: [...new Set(pdf)].slice(0, 3) };
}

/** Evidence class from how the page was tied to the establishment (research spec §3). */
export function evidenceFor(url: string, identity: IdentityMethod): Evidence {
  if (isMarketplace(url)) return "SECONDARY_SOURCED";
  if (identity === "official-domain") return "OFFICIAL_ESTABLISHMENT";
  if (identity === "linked-from-official") return isOwnOrdering(url) || /\.pdf(\?|$)/i.test(url) ? "OFFICIAL_ESTABLISHMENT" : "SECONDARY_SOURCED";
  return "INDEPENDENT_EVIDENCE";
}

const SOURCE_LINE: Record<Evidence, string> = {
  OFFICIAL_ESTABLISHMENT: "From this restaurant's own menu",
  OFFICIAL_CHAIN_APPLICABLE: "From the chain's own published menu",
  SECONDARY_SOURCED: "From a third-party menu listing",
  INDEPENDENT_EVIDENCE: "From a page naming this restaurant and its location",
  INSUFFICIENT: "Not enough information",
};

/** Provenance: bumped whenever page extraction changes what is read. */
export const MENU_EXTRACTOR_VERSION = "menu-stages/1";

export function toOrders(dishes: FoundDish[], evidence: Evidence, identity: IdentityMethod, pageUrl: string, retrievedAt = new Date().toISOString()): Order[] {
  return dishes.map((dish) => ({
    id: dish.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 60),
    intent: "hungry" as const,
    title: dish.name,
    minutes: "",
    lines: [
      {
        name: dish.name,
        cal: 0,
        p: 0,
        c: 0,
        f: 0,
        fiber: 0,
        basis: "estimate" as const,
        unknown: ["cal", "p", "c", "f", "fiber"],
      },
    ],
    price: dish.price,
    priceStatus: dish.price == null ? ("unavailable" as const) : dish.priceStatus === "verified" ? ("verified" as const) : ("listed" as const),
    nutritionStatus: "unavailable" as const,
    extractorVersion: MENU_EXTRACTOR_VERSION,
    evidence,
    identity,
    sourceUrl: pageUrl,
    retrievedAt,
    note: `${SOURCE_LINE[evidence]}. ${pageUrl}`,
  }));
}

type Best = { url: string; dishes: FoundDish[]; identity: IdentityMethod; evidence: Evidence };

const RANK: Record<Evidence, number> = { OFFICIAL_ESTABLISHMENT: 4, OFFICIAL_CHAIN_APPLICABLE: 3, INDEPENDENT_EVIDENCE: 2, SECONDARY_SOURCED: 1, INSUFFICIENT: 0 };

export function chooseBest(pages: Page[], place: DiscoveredPlace & { town?: string }, log: StageLog[]): Best | null {
  let best: Best | null = null;
  for (const page of pages) {
    if (!page?.html) continue;
    if (deniedHost(page.url) && !isMarketplace(page.url)) {
      log.push({ stage: "identity", ms: 0, ok: false, detail: `${page.url} denied source` });
      continue;
    }
    const identity = verifyIdentity(page.url, page.html, place, page.linkedFromOfficial);
    if (!identity) {
      log.push({ stage: "identity", ms: page.ms, ok: false, detail: `${page.url} not tied to ${place.name}` });
      continue;
    }
    const dishes = extractDishes(page.html);
    log.push({ stage: "extract", ms: page.ms, ok: dishes.length > 0, detail: `${page.status} ${page.url} dishes ${dishes.length} identity ${identity}` });
    if (dishes.length === 0) continue;
    const evidence = evidenceFor(page.url, identity);
    if (!best || RANK[evidence] > RANK[best.evidence] || (RANK[evidence] === RANK[best.evidence] && dishes.length > best.dishes.length)) {
      best = { url: page.url, dishes, identity, evidence };
    }
  }
  return best;
}

function resultFrom(best: Best, log: StageLog[]): StagedResult {
  return {
    evidence: best.evidence,
    orders: toOrders(best.dishes, best.evidence, best.identity, best.url),
    note: `${best.dishes.length} items read from ${best.url}.`,
    sourceUrl: best.url,
    log,
  };
}

/**
 * Engine items into orders. Nutrition the establishment published stays published;
 * a value it did not print is marked unknown, never zero. No price is invented.
 */
export function ordersFromEngine(items: EngineItem[], evidence: Evidence, identity: IdentityMethod, sourceUrl: string, retrievedAt = new Date().toISOString()): Order[] {
  return items.map((item) => {
    const [order] = toOrders([{ name: item.name, price: item.price, priceStatus: item.price == null ? "unavailable" : "listed", via: "structured" }], evidence, identity, sourceUrl, retrievedAt);
    const line = { ...order.lines[0], ...(item.description ? { detail: item.description } : {}) };
    const n = item.nutrition;
    if (!n || n.cal == null) return { ...order, lines: [line] };
    const unknown = (["cal", "p", "c", "f", "fiber"] as const).filter((k) => n[k] == null);
    return {
      ...order,
      nutritionStatus: "published" as const,
      lines: [{ ...line, cal: n.cal, p: n.p ?? 0, c: n.c ?? 0, f: n.f ?? 0, fiber: n.fiber ?? 0, basis: "menu" as const, unknown: unknown.length ? [...unknown] : undefined }],
    };
  });
}

type Branch = "website" | "engine";

/** The engine shares the customer-facing research window (about 15 s); later finds continue in the background. */
const ENGINE_BUDGET_MS = 12_000;
const OWN_SITE_GUESS_MS = 4_000;

/**
 * Runs the website branch and the search branch in parallel. `onFound` receives each
 * verified result as soon as it exists so the customer sees it progressively.
 */
export async function researchStaged(
  place: DiscoveredPlace,
  onFound?: (result: StagedResult, branch: Branch) => Promise<void> | void,
  onStart?: (branch: Branch) => void,
): Promise<StagedResult> {
  const log: StageLog[] = [];
  let known = safeHttpUrl(place.website);
  const results: StagedResult[] = [];

  const siteBranch = async (): Promise<StagedResult | null> => {
    if (!known) return null;
    const origin = new URL(known).origin;
    const urls = [...new Set([known, ...["/menu", "/menus", "/our-menu", "/food-menu"].map((path) => safeHttpUrl(`${origin}${path}`))].filter((url): url is string => Boolean(url)))].slice(0, 5);
    const pages = (await Promise.all(urls.map((url) => fetchPage(url, false, log)))).filter((page): page is Page => Boolean(page));
    const where = await placeWhere(place.lat, place.lng, place.detail);
    const identityPlace = { ...place, town: where.town };
    const linked: string[] = [];
    for (const page of pages) {
      if (!page.html || !verifyIdentity(page.url, page.html, identityPlace, false)) continue;
      const links = linkedPages(page.html, page.url);
      linked.push(...links.order, ...links.pdf);
    }
    const seen = new Set(urls);
    const extra = (await Promise.all([...new Set(linked)].filter((url) => !seen.has(url)).slice(0, 5).map((url) => fetchPage(url, true, log)))).filter((page): page is Page => Boolean(page));
    const best = chooseBest([...pages, ...extra], identityPlace, log);
    return best ? resultFrom(best, log) : null;
  };

  // The universal engine on the restaurant's own site (DEC-037): structured and embedded data,
  // item pages, nutrition pages and PDFs, with shared per-site intelligence. Robots-respecting.
  const engineBranch = async (): Promise<StagedResult | null> => {
    if (!known) return null;
    const { researchSite } = await import("./research/engine/pipeline.ts");
    const { loadIntel, recordResearch, scopeFor } = await import("./research/engine/intel-store.ts");
    const scope = scopeFor({ site: known });
    const intel = await loadIntel(scope).catch(() => []);
    const fetcher = async (url: string) => {
      const t = Date.now();
      try {
        const res = await safeFetch(url, { timeoutMs: 6_000, maxBytes: 4_000_000 });
        return { url: res.url, status: res.status, text: res.text, contentType: res.contentType, ms: Date.now() - t };
      } catch {
        return null;
      }
    };
    const started = Date.now();
    const research = await researchSite(known, { fetcher, intel, keepText: true, maxFetches: 8, timeBudgetMs: ENGINE_BUDGET_MS });
    void recordResearch(scope, research).catch(() => undefined);
    log.push({ stage: "engine", ms: Date.now() - started, ok: research.stages.validated, detail: `${research.items.length} items ${research.bestMethod ?? "none"} ${research.failure ?? ""}`.trim() });
    if (!research.stages.validated || research.items.length === 0) return null;
    const where = await placeWhere(place.lat, place.lng, place.detail);
    const identityPlace = { ...place, town: where.town };
    // Pages reached from the establishment's own listed website are tied to it when one of them names it.
    const tied = (research.pages ?? []).map((p) => ({ url: p.url, identity: verifyIdentity(p.url, p.text, identityPlace, true) })).find((p) => p.identity);
    if (!tied?.identity) {
      log.push({ stage: "identity", ms: 0, ok: false, detail: `engine pages not tied to ${place.name}` });
      return null;
    }
    const sourceUrl = research.menuSources[0] ?? tied.url;
    const evidence = evidenceFor(sourceUrl, tied.identity);
    const retrievedAt = new Date().toISOString();
    const orders = ordersFromEngine(research.items, evidence, tied.identity, sourceUrl, retrievedAt);
    return { evidence, orders, note: `${orders.length} items read from ${sourceUrl}.`, sourceUrl, log };
  };

  const run = async (branch: Branch, job: () => Promise<StagedResult | null>) => {
    try {
      const result = await job();
      if (result) {
        results.push(result);
        if (onFound) await onFound(result, branch);
      }
    } catch (error) {
      log.push({ stage: branch, ms: 0, ok: false, detail: error instanceof Error ? error.message : "failed" });
    }
  };

  // No listed website: look for the establishment's own site (DEC-043; no search-engine scraping).
  if (!known) {
    const started = Date.now();
    // The town and road come from the coordinates (cached per ~1 m); only used for the strict page check.
    const spot = place.brandWikidata || place.phone || /^\d/.test(place.detail) ? null : await placeAddress(place.lat, place.lng);
    const where = spot ? { town: spot.town } : await placeWhere(place.lat, place.lng, place.detail);
    const road = spot?.road ?? undefined;
    // Each guessed domain gets at most 4 s; the whole search stays inside the first-results window.
    const found = await findOwnSite({ ...place, town: where.town, road }, async (url) => {
      const page = await Promise.race([fetchPage(url, false, log), new Promise<null>((resolve) => setTimeout(() => resolve(null), OWN_SITE_GUESS_MS))]);
      return page?.html ? { url: page.url, html: page.html } : null;
    });
    log.push({ stage: "own-site", ms: Date.now() - started, ok: Boolean(found.url), detail: found.url ? `${found.how} ${found.url}` : `none (tried ${found.tried.length})` });
    known = safeHttpUrl(found.url ?? undefined);
    if (known) place = { ...place, website: known };
  }
  const branches: [Branch, () => Promise<StagedResult | null>][] = known ? [["website", siteBranch], ["engine", engineBranch]] : [];
  for (const [branch] of branches) onStart?.(branch);
  await Promise.all(branches.map(([branch, job]) => run(branch, job)));

  const best = results.sort((a, b) => RANK[b.evidence] - RANK[a.evidence] || b.orders.length - a.orders.length)[0];
  if (best) return { ...best, log };
  return { evidence: "INSUFFICIENT", orders: [], note: "No readable menu tied to this restaurant yet.", log };
}
