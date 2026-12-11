/**
 * Deterministic staged menu research for one establishment (research spec §2).
 * No AI calls (register AI-02). Every fetch goes through safeFetch (SEC-02).
 *
 * One pass through the universal engine (DEC-044), see researchStaged.
 * A page contributes items only after verifyIdentity ties it to this establishment.
 */
import type { Evidence, IdentityMethod, Order } from "./order.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import type { FoundDish } from "./menu-extract.ts";
import type { EngineItem } from "./research/engine/structured.ts";
import { isPrimaryMeal } from "./classify.ts";
import { robotsAllow } from "./robots.ts";
import { safeFetch, screenUrl } from "./safe-fetch.ts";
import {
  findOwnSite,
  isMarketplace,
  placeAddress,
  isOwnOrdering,
  placeWhere,
  verifyIdentity,
} from "./source-discovery.ts";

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

export type Page = {
  url: string;
  status: number;
  ms: number;
  html: string;
  linkedFromOfficial: boolean;
};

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

async function fetchPage(
  url: string,
  linkedFromOfficial: boolean,
  log: StageLog[],
): Promise<Page | null> {
  const started = Date.now();
  try {
    const allowed = await robotsAllow(url, (u) =>
      safeFetch(u, { timeoutMs: 4000, accept: "text/plain,*/*;q=0.1" }).catch(() => null),
    );
    if (!allowed) {
      log.push({
        stage: "fetch",
        ms: Date.now() - started,
        ok: false,
        detail: `${url} disallowed by robots.txt (not read)`,
      });
      return null;
    }
    const response = await safeFetch(url);
    const isPdf = /pdf/i.test(response.contentType) || /\.pdf(\?|$)/i.test(response.url);
    const html = response.ok ? (isPdf ? pdfToText(response.text) : response.text) : "";
    if (/just a moment|security checkpoint|captcha/i.test(html.slice(0, 5000))) {
      log.push({
        stage: "fetch",
        ms: Date.now() - started,
        ok: false,
        detail: `${url} bot check (not bypassed)`,
      });
      return null;
    }
    return {
      url: response.url,
      status: response.status,
      ms: Date.now() - started,
      html,
      linkedFromOfficial,
    };
  } catch (error) {
    log.push({
      stage: "fetch",
      ms: Date.now() - started,
      ok: false,
      detail: `${url} ${error instanceof Error ? error.message : "failed"}`,
    });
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
    // Marketplace listings (DoorDash, Uber Eats, ...) are never read automatically: no permission (DEC-044).
    else if (isMarketplace(safe)) continue;
    else if (isOwnOrdering(safe) || /\/order(?:-online)?\b|online-order/i.test(safe))
      order.push(safe);
  }
  return { order: [...new Set(order)].slice(0, 4), pdf: [...new Set(pdf)].slice(0, 3) };
}

/** Evidence class from how the page was tied to the establishment (research spec §3). */
export function evidenceFor(url: string, identity: IdentityMethod): Evidence {
  if (isMarketplace(url)) return "SECONDARY_SOURCED";
  if (identity === "official-domain") return "OFFICIAL_ESTABLISHMENT";
  if (identity === "linked-from-official")
    return isOwnOrdering(url) || /\.pdf(\?|$)/i.test(url)
      ? "OFFICIAL_ESTABLISHMENT"
      : "SECONDARY_SOURCED";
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

export function toOrders(
  dishes: FoundDish[],
  evidence: Evidence,
  identity: IdentityMethod,
  pageUrl: string,
  retrievedAt = new Date().toISOString(),
): Order[] {
  return dishes.map((dish) => ({
    id: dish.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 60),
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
    priceStatus:
      dish.price == null
        ? ("unavailable" as const)
        : dish.priceStatus === "verified"
          ? ("verified" as const)
          : ("listed" as const),
    nutritionStatus: "unavailable" as const,
    extractorVersion: MENU_EXTRACTOR_VERSION,
    evidence,
    identity,
    sourceUrl: pageUrl,
    retrievedAt,
    note: `${SOURCE_LINE[evidence]}. ${pageUrl}`,
  }));
}

const RANK: Record<Evidence, number> = {
  OFFICIAL_ESTABLISHMENT: 4,
  OFFICIAL_CHAIN_APPLICABLE: 3,
  INDEPENDENT_EVIDENCE: 2,
  SECONDARY_SOURCED: 1,
  INSUFFICIENT: 0,
};

/**
 * Engine items into orders. Nutrition the establishment published stays published;
 * a value it did not print is marked unknown, never zero. No price is invented.
 */
export function ordersFromEngine(
  items: EngineItem[],
  evidence: Evidence,
  identity: IdentityMethod,
  sourceUrl: string,
  retrievedAt = new Date().toISOString(),
): Order[] {
  return items.map((item) => {
    const [order] = toOrders(
      [
        {
          name: item.name,
          price: item.price,
          priceStatus: item.price == null ? "unavailable" : "listed",
          via: "structured",
        },
      ],
      evidence,
      identity,
      sourceUrl,
      retrievedAt,
    );
    const line = { ...order.lines[0], ...(item.description ? { detail: item.description } : {}) };
    const n = item.nutrition;
    if (!n || n.cal == null) return { ...order, lines: [line] };
    const unknown = (["cal", "p", "c", "f", "fiber"] as const).filter((k) => n[k] == null);
    return {
      ...order,
      nutritionStatus: "published" as const,
      lines: [
        {
          ...line,
          cal: n.cal,
          p: n.p ?? 0,
          c: n.c ?? 0,
          f: n.f ?? 0,
          fiber: n.fiber ?? 0,
          basis: "menu" as const,
          unknown: unknown.length ? [...unknown] : undefined,
        },
      ],
    };
  });
}

type Branch = "engine" | "linked";

/** Meals a customer could order as a meal (not sides, drinks or sauces). */
export function usefulMeals(orders: Order[]) {
  return orders.filter((o) => isPrimaryMeal(o.title)).length;
}

/** The engine shares the customer-facing research window (about 15 s); later finds continue in the background. */
const ENGINE_BUDGET_MS = 12_000;
const OWN_SITE_GUESS_MS = 4_000;
/** At most this many of the site's own ordering / PDF links are read when the site itself gives too few meals. */
const LINKED_PAGES = 3;
/** Provisional research threshold (owner directive 2026-12-09): fewer useful meals than this → follow linked menus. Not a menu limit. */
export const ENOUGH_MEALS = 5;

/**
 * One research pass for an independent establishment (DEC-044):
 * 1. its own site: listed by the map, or found by findOwnSite (DEC-043);
 * 2. the universal engine on that site (structured data, markup, item pages, PDFs; robots respected);
 * 3. only if the site yields fewer than ENOUGH_MEALS useful meals: up to 3 of its own ordering or PDF
 *    pages that it links to, read from pages the engine already fetched (no second crawl of the site).
 *    Marketplace listings are never read.
 * `onFound` receives the verified result as soon as it exists.
 */
export async function researchStaged(
  place: DiscoveredPlace,
  onFound?: (result: StagedResult, branch: Branch) => Promise<void> | void,
  onStart?: (branch: Branch) => void,
): Promise<StagedResult> {
  const log: StageLog[] = [];
  const none: StagedResult = {
    evidence: "INSUFFICIENT",
    orders: [],
    note: "No readable menu tied to this restaurant yet.",
    log,
  };
  let known = safeHttpUrl(place.website);

  // No listed website: look for the establishment's own site (DEC-043; no search-engine scraping).
  if (!known) {
    const started = Date.now();
    // The town and road come from the coordinates (cached per ~1 m); only used for the strict page check.
    const spot =
      place.brandWikidata || place.phone || /^\d/.test(place.detail)
        ? null
        : await placeAddress(place.lat, place.lng);
    const where = spot ? { town: spot.town } : await placeWhere(place.lat, place.lng, place.detail);
    const road = spot?.road ?? undefined;
    // Each guessed domain gets at most 4 s; the whole search stays inside the first-results window.
    const found = await findOwnSite({ ...place, town: where.town, road }, async (url) => {
      const page = await Promise.race([
        fetchPage(url, false, log),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), OWN_SITE_GUESS_MS)),
      ]);
      return page?.html ? { url: page.url, html: page.html } : null;
    });
    log.push({
      stage: "own-site",
      ms: Date.now() - started,
      ok: Boolean(found.url),
      detail: found.url ? `${found.how} ${found.url}` : `none (tried ${found.tried.length})`,
    });
    known = safeHttpUrl(found.url ?? undefined);
    if (known) place = { ...place, website: known };
  }
  if (!known) return none;

  const deliver = async (result: StagedResult, branch: Branch) => {
    if (onFound) await onFound(result, branch);
    return result;
  };
  const where = await placeWhere(place.lat, place.lng, place.detail);
  const identityPlace = { ...place, town: where.town };

  onStart?.("engine");
  const { researchSite, extractPage } = await import("./research/engine/pipeline.ts");
  const { validateItems } = await import("./research/engine/validate.ts");
  const { loadIntel, recordResearch, scopeFor } = await import("./research/engine/intel-store.ts");
  const scope = scopeFor({ site: known });
  const intel = await loadIntel(scope).catch(() => []);
  const fetcher = async (url: string) => {
    const t = Date.now();
    try {
      const res = await safeFetch(url, { timeoutMs: 6_000, maxBytes: 4_000_000 });
      return {
        url: res.url,
        status: res.status,
        text: res.text,
        contentType: res.contentType,
        ms: Date.now() - t,
      };
    } catch {
      return null;
    }
  };
  const started = Date.now();
  const research = await researchSite(known, {
    fetcher,
    intel,
    keepText: true,
    maxFetches: 8,
    timeBudgetMs: ENGINE_BUDGET_MS,
  });
  void recordResearch(scope, research).catch(() => undefined);
  log.push({
    stage: "engine",
    ms: Date.now() - started,
    ok: research.stages.validated,
    detail:
      `${research.items.length} items ${research.bestMethod ?? "none"} ${research.failure ?? ""}`.trim(),
  });
  const pages = research.pages ?? [];

  let siteResult: StagedResult | null = null;
  if (research.stages.validated && research.items.length > 0) {
    // Pages reached from the establishment's own listed website are tied to it when one of them names it.
    const tied = pages
      .map((p) => ({ url: p.url, identity: verifyIdentity(p.url, p.text, identityPlace, true) }))
      .find((p) => p.identity);
    if (tied?.identity) {
      const sourceUrl = research.menuSources[0] ?? tied.url;
      const evidence = evidenceFor(sourceUrl, tied.identity);
      const orders = ordersFromEngine(
        research.items,
        evidence,
        tied.identity,
        sourceUrl,
        new Date().toISOString(),
      );
      siteResult = {
        evidence,
        orders,
        note: `${orders.length} items read from ${sourceUrl}.`,
        sourceUrl,
        log,
      };
      if (usefulMeals(orders) >= ENOUGH_MEALS) return deliver(siteResult, "engine");
      // Too few useful meals: deliver what the site has now, then look at its own linked menus.
      await deliver(siteResult, "engine");
    } else
      log.push({
        stage: "identity",
        ms: 0,
        ok: false,
        detail: `engine pages not tied to ${place.name}`,
      });
  }

  // The site gave too few useful meals: its own ordering and PDF links.
  const linked = [
    ...new Set(
      pages.flatMap((p) => {
        const l = linkedPages(p.text, p.url);
        return [...l.order, ...l.pdf];
      }),
    ),
  ]
    .filter((url) => !pages.some((p) => p.url === url))
    .slice(0, LINKED_PAGES);
  if (linked.length === 0) return siteResult ?? none;
  onStart?.("linked");
  const fetched = (await Promise.all(linked.map((url) => fetchPage(url, true, log)))).filter(
    (page): page is Page => Boolean(page?.html),
  );
  let best: StagedResult | null = siteResult;
  for (const page of fetched) {
    const identity = verifyIdentity(page.url, page.html, identityPlace, true);
    if (!identity) {
      log.push({
        stage: "identity",
        ms: page.ms,
        ok: false,
        detail: `${page.url} not tied to ${place.name}`,
      });
      continue;
    }
    const valid = validateItems(extractPage(page.html, page.url).items).valid;
    log.push({
      stage: "extract",
      ms: page.ms,
      ok: valid.length > 0,
      detail: `${page.status} ${page.url} items ${valid.length} identity ${identity}`,
    });
    if (valid.length === 0) continue;
    const evidence = evidenceFor(page.url, identity);
    const orders = ordersFromEngine(valid, evidence, identity, page.url, new Date().toISOString());
    if (
      best &&
      (RANK[best.evidence] > RANK[evidence] ||
        (RANK[best.evidence] === RANK[evidence] && usefulMeals(best.orders) >= usefulMeals(orders)))
    )
      continue;
    best = {
      evidence,
      orders,
      note: `${orders.length} items read from ${page.url}.`,
      sourceUrl: page.url,
      log,
    };
  }
  if (best && best !== siteResult) return deliver(best, "linked");
  return best ?? none;
}
