/**
 * Universal site research pipeline (OC-8 §1–§4; DEC-037).
 *
 * One establishment website in, validated menu items and a staged account out.
 * Works the same for a national chain, a regional chain, a diner or a gas
 * station: home page → robots.txt → candidates from links, sitemaps and prior
 * intelligence → parallel fetches within a budget → every extraction method on
 * every page → validation → nutrition merged by item name. Robots.txt and bot
 * checks are obeyed; nothing is bypassed and nothing is invented.
 */
import { layoutNutritionRows } from "./pdf-layout.ts";
import { extractDishes, FOOD, pageText } from "../../menu-extract.ts";
import { isDrink } from "../../classify.ts";
import { pathAllowed, robotsRules } from "../../robots.ts";
import {
  type Candidate,
  documentCandidates,
  linkedNutritionDocument,
  fallbackCandidates,
  linkCandidates,
  rankCandidates,
  robotsSitemaps,
  sameSite,
  sitemapCandidates,
  sitemapLocs,
} from "./discover.ts";
import { linkedItems } from "./links.ts";
import { menuRows, nutritionRows, pdfLines } from "./pdf.ts";
import {
  dataShape,
  embeddedBlocks,
  type EngineItem,
  type ExtractMethod,
  structuredItems,
} from "./structured.ts";
import { markupItems } from "./markup.ts";
import { validateItems } from "./validate.ts";

export const ENGINE_VERSION = "engine/2";

export type Fetched = {
  url: string;
  status: number;
  text: string;
  contentType?: string;
  ms: number;
} | null;
export type EngineFetcher = (url: string) => Promise<Fetched>;
export type IntelHint = {
  url: string;
  kind: Candidate["kind"];
  successes: number;
  failures: number;
  method?: string | null;
};

export type Outcome =
  | "success"
  | "partial"
  | "empty"
  | "invalid"
  | "not_found"
  | "blocked"
  | "robots"
  | "error"
  | "off_site";
export type Attempt = {
  url: string;
  finalUrl: string | null;
  kind: Candidate["kind"];
  from: Candidate["from"];
  status: number | null;
  ms: number;
  methods: Partial<Record<ExtractMethod, number>>;
  raw: number;
  valid: number;
  withNutrition: number;
  outcome: Outcome;
  reason: string | null;
  bestMethod: ExtractMethod | null;
  /** Names of rejected candidates (diagnostics only). */
  sample?: string[];
};
export type Failure =
  | "unreachable"
  | "blocked"
  | "robots_disallowed"
  | "no_source_found"
  | "javascript_only"
  | "data_not_menu"
  | "no_items"
  | null;
export type SiteResearch = {
  site: string;
  engine: string;
  stages: {
    reachable: boolean;
    sourceDiscovered: boolean;
    extracted: boolean;
    validated: boolean;
    nutritionPublished: boolean;
  };
  items: EngineItem[];
  menuSources: string[];
  /** Nutrition documents on another host, each named on one of the site's own pages (DEC-063). */
  linkedDocuments?: string[];
  nutritionSources: string[];
  bestMethod: ExtractMethod | null;
  failure: Failure;
  attempts: Attempt[];
  candidates: { url: string; kind: string; from: string; score: number }[];
  ms: number;
  diagnostics: Record<string, unknown>;
  /** Text of the pages items came from, in memory only (keepText), for coverage and context reading. */
  pages?: { url: string; text: string }[];
};

const BOT_CHECK =
  /just a moment|security checkpoint|captcha|attention required|access denied|verify you are (a )?human|are you a robot|px-captcha|cf-chl/i;

function key(name: string) {
  return name
    .toLowerCase()
    .replace(/[®™*†]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function jsOnly(html: string) {
  const text = pageText(html);
  const scripts = (html.match(/<script/gi) ?? []).length;
  return /enable javascript|requires javascript/i.test(text) || (text.length < 1500 && scripts > 5);
}

/** Extract every way we know from one fetched page. */
export function extractPage(
  text: string,
  url: string,
  contentType = "",
): { items: EngineItem[]; methods: Partial<Record<ExtractMethod, number>>; shape: unknown } {
  const methods: Partial<Record<ExtractMethod, number>> = {};
  const isPdf = /pdf/i.test(contentType) || /\.pdf(\?|$)/i.test(url) || text.startsWith("%PDF");
  if (isPdf) {
    const lines = pdfLines(text);
    // A nutrition table (published values) first, read line by line or, for designed tables
    // (sideways headings, wrapped names), by position (DEC-063); otherwise a menu's dish rows.
    const table = nutritionRows(lines);
    const layout = table.length >= 20 ? [] : layoutNutritionRows(text);
    const best = layout.length > table.length ? layout : table;
    const rows = best.length >= 3 ? best : menuRows(lines);
    methods.pdf = rows.length;
    return { items: rows, methods, shape: { pdfLines: lines.length, sample: lines.slice(0, 12) } };
  }
  const structured = structuredItems(text);
  for (const b of structured.blocks) methods[b.method] = (methods[b.method] ?? 0) + b.items;
  // Running-text matches ("$" near words) are weak: kept only when the name itself is food.
  const html: EngineItem[] = extractDishes(text)
    .filter((d) => d.via !== "text" || FOOD.test(d.name))
    .map((d) => ({
      name: d.name,
      price: d.price,
      nutrition: null,
      category: null,
      description: null,
      via: "html" as const,
    }));
  methods.html = html.length;
  const markup = markupItems(text);
  if (markup.length) methods.markup = markup.length;
  const linked = linkedItems(text, url);
  if (linked.length) methods.item_links = linked.length;
  const byName = new Map<string, EngineItem>();
  for (const item of [...structured.items, ...markup, ...html, ...linked]) {
    const k = key(item.name);
    if (!byName.has(k)) byName.set(k, item);
  }
  let shape: unknown = null;
  if (structured.items.length === 0) {
    // Diagnostics only: the shape (keys and sizes) of the largest embedded block, never its text.
    const largest = embeddedBlocks(text).sort((a, b) => b.bytes - a.bytes)[0];
    if (largest)
      shape = {
        method: largest.method,
        label: largest.label,
        bytes: largest.bytes,
        shape: dataShape(largest.data),
      };
  }
  return { items: [...byName.values()], methods, shape };
}

/** Which method produced most of the valid items. */
function dominant(items: EngineItem[]): ExtractMethod | null {
  const counts = new Map<ExtractMethod, number>();
  for (const i of items) counts.set(i.via, (counts.get(i.via) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** A page that sends us to a sign-in form is behind an access control. */
const NUTRITION_PAGE = /nutrition|allergen|calorie/i;
const SIGN_IN = /\/(log-?in|sign-?in|signin|account\/(log|sign)|auth|sso)(\/|\.|$)/i;

/** robots.txt is small; a slow answer is treated as no answer. */
export const ROBOTS_TIMEOUT_MS = 6_000;

export type ResearchOptions = {
  fetcher: EngineFetcher;
  intel?: IntelHint[];
  /** Extra same-establishment URLs to consider (e.g. a listing's website field). */
  seeds?: string[];
  maxFetches?: number;
  keepText?: boolean;
  timeBudgetMs?: number;
  now?: () => number;
  /** Follow nutrition, allergen and menu documents named anywhere in fetched pages (DEC-052). Default on. */
  documents?: boolean;
};

export async function researchSite(
  siteUrl: string,
  options: ResearchOptions,
): Promise<SiteResearch> {
  const now = options.now ?? Date.now;
  const started = now();
  const maxFetches = options.maxFetches ?? 12;
  const budget = options.timeBudgetMs ?? 25_000;
  let fetches = 0;
  const attempts: Attempt[] = [];
  const diagnostics: Record<string, unknown> = {};
  const origin = new URL(siteUrl).origin;
  const result = (partial: Partial<SiteResearch>): SiteResearch => ({
    site: origin,
    engine: ENGINE_VERSION,
    stages: {
      reachable: false,
      sourceDiscovered: false,
      extracted: false,
      validated: false,
      nutritionPublished: false,
    },
    items: [],
    menuSources: [],
    nutritionSources: [],
    bestMethod: null,
    failure: null,
    attempts,
    candidates: [],
    ms: now() - started,
    diagnostics,
    ...partial,
  });
  // Every fetch is bounded by the remaining time budget, so research always
  // returns its diagnostics even when a site stalls mid-response.
  const fetchOne = async (url: string, capMs = Infinity): Promise<Fetched> => {
    fetches += 1;
    const remaining = Math.min(capMs, budget - (now() - started));
    if (remaining <= 0) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stalled = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), remaining);
    });
    try {
      return await Promise.race([options.fetcher(url).catch(() => null), stalled]);
    } finally {
      clearTimeout(timer);
    }
  };

  // robots.txt first (RFC 9309): 401/403 means disallow everything; 404 and other
  // 4xx mean no restrictions; a server error or no answer means we must assume
  // complete disallow, so the site is reported unreachable and retried later.
  const robots = await fetchOne(new URL("/robots.txt", origin).toString(), ROBOTS_TIMEOUT_MS);
  if (!robots || robots.status >= 500) {
    diagnostics.robots = robots ? { status: robots.status, ms: robots.ms } : { status: null };
    return result({
      failure: "unreachable",
      diagnostics: {
        ...diagnostics,
        note: "robots.txt did not answer; RFC 9309 requires assuming the site is closed to crawlers",
      },
    });
  }
  let rules = { disallow: [] as string[], allow: [] as string[] };
  if (robots && (robots.status === 401 || robots.status === 403))
    rules = { disallow: ["/"], allow: [] };
  else if (
    robots &&
    robots.status < 400 &&
    robots.text &&
    !BOT_CHECK.test(robots.text.slice(0, 2000))
  )
    rules = robotsRules(robots.text);
  diagnostics.robots = robots ? { status: robots.status, ms: robots.ms } : { status: null };
  const allowed = (url: string) => {
    try {
      return pathAllowed(rules, new URL(url).pathname + new URL(url).search);
    } catch {
      return false;
    }
  };

  // Home page (or the given page): reachability and the first set of links.
  const homeUrl = siteUrl;
  if (!allowed(homeUrl))
    return result({
      failure: "robots_disallowed",
      diagnostics: { ...diagnostics, note: "robots.txt disallows the site for our agent" },
    });
  const fetchedHome = await fetchOne(homeUrl);
  // A home page that redirects to another site is not this establishment's site.
  const home = fetchedHome && sameSite(fetchedHome.url, origin) ? fetchedHome : null;
  const homeOk = Boolean(home && home.status < 400 && home.text);
  const kept: { url: string; text: string }[] = [];
  // The home page is kept first so callers can follow its own ordering and PDF links without refetching it.
  if (options.keepText && home && homeOk) kept.push({ url: home.url, text: home.text.slice(0, 400_000) });
  if (
    home &&
    (home.status === 401 ||
      home.status === 403 ||
      home.status === 429 ||
      BOT_CHECK.test(home.text.slice(0, 5000)))
  ) {
    return result({
      stages: {
        reachable: true,
        sourceDiscovered: false,
        extracted: false,
        validated: false,
        nutritionPublished: false,
      },
      failure: "blocked",
      diagnostics: { ...diagnostics, home: { status: home.status } },
    });
  }
  if (fetchedHome && !home) diagnostics.offSite = new URL(fetchedHome.url).hostname;
  diagnostics.home = home
    ? {
        status: home.status,
        finalUrl: home.url,
        ms: home.ms,
        bytes: home.text.length,
        jsOnly: homeOk ? jsOnly(home.text) : null,
        title: home.text.match(/<title[^>]*>([^<]{0,120})/i)?.[1]?.trim() ?? null,
      }
    : null;

  // Candidates: prior intelligence, the site's own links, sitemaps, then fallbacks.
  const candidates: Candidate[] = [];
  for (const hint of options.intel ?? [])
    if (sameSite(hint.url, origin))
      candidates.push({
        url: hint.url,
        kind: hint.kind,
        score: 1 + hint.successes * 0.1,
        from: "intel",
      });
  for (const seed of options.seeds ?? [])
    if (sameSite(seed, origin))
      candidates.push({ url: seed, kind: "menu", score: 0.7, from: "link" });
  if (home && homeOk) candidates.push(...linkCandidates(home.text, home.url));
  // Sitemaps are read up front for a site we know nothing about, and only on
  // demand when proven sources exist (minimal repeated work).
  let sitemapsRead = false;
  const readSitemaps = async () => {
    sitemapsRead = true;
    const sitemapRoots = robots && robots.status < 400 ? robotsSitemaps(robots.text, origin) : [];
    if (sitemapRoots.length === 0) sitemapRoots.push(new URL("/sitemap.xml", origin).toString());
    let sitemapUrls: string[] = [];
    const sitemapLog: { url: string; status: number | null; urls: number }[] = [];
    for (const root of sitemapRoots.slice(0, 2)) {
      if (!allowed(root) || fetches >= maxFetches - 4) break;
      const sm = await fetchOne(root);
      if (!sm || sm.status >= 400) {
        sitemapLog.push({ url: root, status: sm?.status ?? null, urls: 0 });
        continue;
      }
      const parsed = sitemapLocs(sm.text);
      sitemapUrls.push(...parsed.urls);
      // One level of sitemap index: the most promising child sitemaps only.
      const children = parsed.sitemaps
        .sort(
          (x, y) =>
            Number(/menu|page|product|nutrition|food/i.test(y)) -
            Number(/menu|page|product|nutrition|food/i.test(x)),
        )
        .slice(0, 2);
      for (const child of children) {
        if (!allowed(child) || fetches >= maxFetches - 4) break;
        const c = await fetchOne(child);
        if (c && c.status < 400) sitemapUrls.push(...sitemapLocs(c.text).urls);
      }
      sitemapLog.push({ url: root, status: sm.status, urls: sitemapUrls.length });
    }
    sitemapUrls = [...new Set(sitemapUrls)];
    diagnostics.sitemaps = sitemapLog;
    return sitemapCandidates(sitemapUrls, origin);
  };
  const proven = (options.intel ?? []).some((h) => h.successes > 0 && sameSite(h.url, origin));
  if (!proven) candidates.push(...(await readSitemaps()));
  const discoveredBySite = candidates.some((c) => c.from !== "fallback");
  candidates.push(...fallbackCandidates(origin));
  const intelMap = new Map((options.intel ?? []).map((h) => [h.url, h]));
  const queue = rankCandidates(
    candidates.filter((c) => sameSite(c.url, origin)),
    intelMap,
    16,
  ).filter((c) => c.kind !== "location");
  // The home page itself is also a source (many small restaurants list the menu there).
  const pages: { cand: Candidate; fetched: NonNullable<Fetched> }[] =
    home && homeOk
      ? [{ cand: { url: home.url, kind: "home", score: 0.3, from: "home" }, fetched: home }]
      : [];
  const tried = new Set<string>([homeUrl, ...(home ? [home.url] : [])]);

  const collected = new Map<string, EngineItem>();
  /** Pages on which a name appeared only as a link to its own page. */
  const linkPages = new Map<string, number>();
  const menuSources = new Set<string>();
  const linkedDocuments = new Set<string>();
  const nutritionSources = new Set<string>();
  const nutritionByName = new Map<string, EngineItem>();
  let sawEmbedded = false;
  let sawRawItems = false;
  const shapes: unknown[] = [];

  // Documents named in scripts and embedded data; nutrition pages' own links to sub-pages and PDFs.
  let harvested = 0;
  const harvest = (fetched: NonNullable<Fetched>) => {
    if (/pdf/i.test(fetched.contentType ?? "") || harvested >= 12) return;
    const found = documentCandidates(fetched.text, fetched.url);
    if (NUTRITION_PAGE.test(fetched.url))
      found.push(
        ...linkCandidates(fetched.text, fetched.url).filter(
          (c) => c.kind === "nutrition" || c.kind === "pdf",
        ),
      );
    for (const c of found) {
      if (harvested >= 12) break;
      if (tried.has(c.url) || queue.some((q) => q.url === c.url)) continue;
      queue.push(c);
      harvested += 1;
    }
    diagnostics.documentsFound = harvested;
  };

  const consider = (cand: Candidate, fetched: NonNullable<Fetched>, attempt: Attempt) => {
    // A linked nutrition document may live on another host (DEC-063); everything else must stay on the site.
    if (!sameSite(fetched.url, origin) && !(cand.from === "document" && linkedNutritionDocument(fetched.url))) {
      attempt.outcome = "off_site";
      attempt.reason = `redirected to ${new URL(fetched.url).hostname}`;
      return;
    }
    if (options.documents !== false) harvest(fetched);
    const ex = extractPage(fetched.text, fetched.url, fetched.contentType);
    attempt.methods = ex.methods;
    attempt.raw = ex.items.length;
    if (Object.entries(ex.methods).some(([m, n]) => m !== "html" && m !== "pdf" && (n ?? 0) >= 0))
      sawEmbedded ||= embeddedBlocks(fetched.text).length > 0;
    if (ex.items.length) sawRawItems = true;
    if (ex.shape && shapes.length < 3)
      shapes.push({ url: fetched.url, ...((ex.shape as object) ?? {}) });
    const v = validateItems(ex.items);
    attempt.valid = v.valid.length;
    attempt.withNutrition = v.valid.filter((i) => i.nutrition).length;
    attempt.bestMethod = dominant(v.valid);
    if (v.valid.length === 0) {
      attempt.outcome = ex.items.length ? "invalid" : "empty";
      // A few rejected names make the next adaptation possible (names only, no page text).
      if (ex.items.length) attempt.sample = ex.items.slice(0, 6).map((i) => i.name.slice(0, 60));
      attempt.reason =
        v.reason ??
        (jsOnly(fetched.text)
          ? "page needs JavaScript and carries no menu data"
          : "no menu items found");
      return;
    }
    attempt.outcome = attempt.withNutrition >= Math.min(3, v.valid.length) ? "success" : "partial";
    // Items on the establishment's own nutrition pages and PDFs are real menu items too.
    for (const item of v.valid) {
      const k = key(item.name);
      if (item.nutrition) {
        nutritionByName.set(k, item);
        nutritionSources.add(fetched.url);
      }
      // Links to dedicated item pages ("/product/…") are items even when featured on many pages.
      if (item.via === "item_links" && !item.itemPage) linkPages.set(k, (linkPages.get(k) ?? 0) + 1);
      const prior = collected.get(k);
      // Same item from two pages of the site: keep every published field (price from one, nutrition from another).
      collected.set(
        k,
        prior
          ? {
              ...prior,
              price: prior.price ?? item.price,
              nutrition: prior.nutrition ?? item.nutrition,
              category: prior.category ?? item.category,
              description: prior.description ?? item.description,
            }
          : item,
      );
      menuSources.add(fetched.url);
      if (cand.from === "document") linkedDocuments.add(fetched.url);
    }
    if (options.keepText && kept.length < 6)
      kept.push({ url: fetched.url, text: fetched.text.slice(0, 400_000) });
    // A menu root often links to category pages that hold the items.
    if (cand.kind === "menu" && v.valid.length < 8) {
      for (const sub of linkCandidates(fetched.text, fetched.url))
        if (sub.kind === "menu" && !tried.has(sub.url))
          queue.push({ ...sub, score: sub.score * 0.8 });
    }
  };

  for (const p of pages) {
    const attempt: Attempt = {
      url: p.cand.url,
      finalUrl: p.fetched.url,
      kind: "home",
      from: "home",
      status: p.fetched.status,
      ms: p.fetched.ms,
      methods: {},
      raw: 0,
      valid: 0,
      withNutrition: 0,
      outcome: "empty",
      reason: null,
      bestMethod: null,
    };
    consider(p.cand, p.fetched, attempt);
    attempts.push(attempt);
  }

  // Enough means enough food: a page of coffees with calories (Dunkin's first sitemap hit) is not a
  // menu to stop at (DEC-063).
  const enough = () => {
    const food = [...collected.values()].filter((i) => !isDrink(i.name) && FOOD.test(i.name));
    // Calorie-only pages (common on chain sites) leave the search open for the full nutrition guide.
    const withProtein = (i: EngineItem) =>
      (i.nutrition?.p ?? null) != null || (nutritionByName.get(key(i.name))?.nutrition?.p ?? null) != null;
    return food.length >= 12 && food.filter(withProtein).length >= 6;
  };
  for (;;) {
    while (queue.length && fetches < maxFetches && now() - started < budget && !enough()) {
      queue.sort((a, b) => b.score - a.score);
      const wave = queue.splice(0, 3).filter((c) => !tried.has(c.url));
      if (!wave.length) continue;
      wave.forEach((c) => tried.add(c.url));
      const results = await Promise.all(
        wave.map(async (cand) => {
          const attempt: Attempt = {
            url: cand.url,
            finalUrl: null,
            kind: cand.kind,
            from: cand.from,
            status: null,
            ms: 0,
            methods: {},
            raw: 0,
            valid: 0,
            withNutrition: 0,
            outcome: "error",
            reason: null,
            bestMethod: null,
          };
          if (!allowed(cand.url)) {
            attempt.outcome = "robots";
            attempt.reason = "disallowed by robots.txt (not read)";
            return { cand, attempt, fetched: null };
          }
          const fetched = await fetchOne(cand.url);
          attempt.status = fetched?.status ?? null;
          attempt.ms = fetched?.ms ?? 0;
          attempt.finalUrl = fetched?.url ?? null;
          if (!fetched) attempt.reason = "no response";
          else if (fetched.status === 404 || fetched.status === 410) attempt.outcome = "not_found";
          else if (
            SIGN_IN.test(new URL(fetched.url).pathname) &&
            !SIGN_IN.test(new URL(cand.url).pathname)
          ) {
            attempt.outcome = "blocked";
            attempt.reason = "redirected to sign-in (not bypassed)";
          } else if (
            fetched.status === 401 ||
            fetched.status === 403 ||
            fetched.status === 429 ||
            BOT_CHECK.test(fetched.text.slice(0, 5000))
          ) {
            attempt.outcome = "blocked";
            attempt.reason = "access refused or bot check (not bypassed)";
          } else if (fetched.status >= 400 || !fetched.text)
            attempt.reason = `HTTP ${fetched.status}`;
          else return { cand, attempt, fetched };
          return { cand, attempt, fetched: null };
        }),
      );
      for (const r of results) {
        if (r.fetched) consider(r.cand, r.fetched, r.attempt);
        attempts.push(r.attempt);
      }
    }
    // Proven sources did not suffice: fall back to full discovery once.
    if (sitemapsRead || enough() || fetches >= maxFetches - 2 || now() - started >= budget) break;
    const more = await readSitemaps();
    candidates.push(...more);
    queue.push(...rankCandidates(more, intelMap, 10).filter((c) => !tried.has(c.url)));
    if (!queue.length) break;
  }

  // Nutrition from nutrition pages and PDFs joins menu items by name; it is published data from the site.
  // A names-only section link repeated on three or more pages of the site is navigation, not an item.
  for (const [k, pages] of linkPages) {
    const item = collected.get(k);
    if (pages >= 3 && item && item.price == null && !item.nutrition && !nutritionByName.has(k)) collected.delete(k);
  }
  const items = [...collected.values()].map((item) =>
    item.nutrition
      ? item
      : { ...item, nutrition: nutritionByName.get(key(item.name))?.nutrition ?? null },
  );
  if (items.length === 0 && nutritionByName.size >= 3) items.push(...nutritionByName.values());
  // The merged menu is validated as a whole too: pages each pass on their own, but
  // a names-only list from one page (filter labels, headings) must not ride along
  // with a nutrition-backed menu from another.
  const whole = validateItems(items);
  items.splice(0, items.length, ...whole.valid);
  const validated = items.length >= 3;
  const extracted = sawRawItems;
  const sourceDiscovered =
    discoveredBySite ||
    attempts.some((a) => a.from === "fallback" && a.status != null && a.status < 400);
  let failure: Failure = null;
  const anyResponse = Boolean(fetchedHome) || attempts.some((a) => a.status != null);
  if (!validated && !anyResponse) failure = "unreachable";
  else if (!validated) {
    if (attempts.length && attempts.every((a) => a.outcome === "robots" || a.kind === "home"))
      failure = "robots_disallowed";
    else if (attempts.some((a) => a.outcome === "blocked") && !sawRawItems) failure = "blocked";
    else if (sawRawItems) failure = "data_not_menu";
    else if ((diagnostics.home as { jsOnly?: boolean } | undefined)?.jsOnly && !sawEmbedded)
      failure = "javascript_only";
    else if (!sourceDiscovered) failure = "no_source_found";
    else failure = "no_items";
  }
  if (shapes.length) diagnostics.embeddedShapes = shapes;
  diagnostics.candidateCount = candidates.length;
  return result({
    stages: {
      reachable: anyResponse,
      sourceDiscovered,
      extracted,
      validated,
      nutritionPublished: validated && items.filter((i) => i.nutrition).length >= 3,
    },
    ...(options.keepText ? { pages: kept } : {}),
    items: validated ? items : [],
    menuSources: [...menuSources],
    linkedDocuments: [...linkedDocuments],
    nutritionSources: [...nutritionSources],
    bestMethod: dominant(items),
    failure,
    candidates: rankCandidates(candidates, intelMap, 12).map((c) => ({
      url: c.url,
      kind: c.kind,
      from: c.from,
      score: Math.round(c.score * 100) / 100,
    })),
  });
}
