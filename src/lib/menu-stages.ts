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
import { robotsAllow } from "./robots.ts";
import { safeFetch, screenUrl } from "./safe-fetch.ts";
import { deniedHost, discoverMenuUrls, isMarketplace, isOwnOrdering, placeWhere, verifyIdentity } from "./source-discovery.ts";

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

type Branch = "website" | "search";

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
  const known = safeHttpUrl(place.website);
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

  const searchBranch = async (): Promise<StagedResult | null> => {
    const found = await discoverMenuUrls(place);
    log.push({ stage: "source-search", ms: 0, ok: found.urls.length > 0, detail: `status ${found.status} ${found.town || "no town"} urls ${found.urls.length}` });
    const candidates = found.urls.filter((url) => !(known && url.replace(/\/$/, "") === known.replace(/\/$/, ""))).slice(0, 3);
    const pages = (await Promise.all(candidates.map((url) => fetchPage(url, false, log)))).filter((page): page is Page => Boolean(page));
    const best = chooseBest(pages, { ...place, town: found.town }, log);
    return best ? resultFrom(best, log) : null;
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

  const branches: [Branch, () => Promise<StagedResult | null>][] = [["search", searchBranch]];
  if (known) branches.unshift(["website", siteBranch]);
  for (const [branch] of branches) onStart?.(branch);
  await Promise.all(branches.map(([branch, job]) => run(branch, job)));

  const best = results.sort((a, b) => RANK[b.evidence] - RANK[a.evidence] || b.orders.length - a.orders.length)[0];
  if (best) return { ...best, log };
  return { evidence: "INSUFFICIENT", orders: [], note: "No readable menu tied to this restaurant yet.", log };
}
