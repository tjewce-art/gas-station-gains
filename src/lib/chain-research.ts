/**
 * Researching a chain's official menu once (OC-5 "Chain intelligence"; CHN-02…08,
 * DEC-029). Runs as a background job ("chain-official:<slug>"), never on the
 * customer's request path.
 *
 * - Reads only the chain's own official domain (chains.ts). A page that redirects
 *   off the official domain is refused.
 * - Items and nutrition come from the page's structured menu data (schema.org
 *   MenuItem / NutritionInformation) and, failing that, its visible menu text.
 * - Restrictions are read from each item's own text and its section heading:
 *   participating locations, limited time, breakfast and late-night hours,
 *   convenience-store preparation needs. Text can only add restrictions.
 * - Coverage is recorded automatically from an explicit, unqualified statement on
 *   the chain's own page ("available at all U.S. locations"). A qualified one
 *   ("except airports") goes to the review queue. Without a statement, items are
 *   confirmed by the chain's own store pages (researchStorePage, corroboration in
 *   chain-rules.ts; OC-6 §1, DEC-031). No routine owner approval is needed.
 * - Third-party nutrition (the chain listing) may fill gaps, labelled as its own
 *   source. It never decides whether an item is on the menu or applies here.
 */
import { chainSchedule, computeSupport, restrictionsFromText, stateCode, storeDayparts, type Capability, type ItemRule } from "./chain-rules.ts";
import { currentChainMenu, locationSamples, openReview, recordCapabilities, recordChainSchedule, recordDayparts, recordSourceCheck, rememberLocation, retireInvalidCurrent, saveChainVersion, saveLocationMenu, sha256Hex, type ChainCoverage, type ChainItem, type SaveVersionResult } from "./chain-store.ts";
import { chainKind, officialDomains, onOfficialDomain } from "./chains.ts";
import { dishName, extractDishes, pageText } from "./menu-extract.ts";
import { robotsAllow } from "./robots.ts";
import { loadIntel, recordResearch, scopeFor } from "./research/engine/intel-store.ts";
import { researchSite, type SiteResearch } from "./research/engine/pipeline.ts";
import { validateItems } from "./research/engine/validate.ts";
import { linkedItems } from "./research/engine/links.ts";
import { storeDirectory, storePageFacts } from "./research/engine/stores.ts";
import type { NutrientKey, Order } from "./order.ts";

/** Bumped whenever extraction changes what is read from a page. Stored with each version. */
/**
 * Bumped whenever the reader learns something new (DEC-063/064: linked guide PDFs, position-based
 * tables, split page data). A saved chain menu read by an older reader is re-read in the background.
 */
export const CHAIN_EXTRACTOR_VERSION = "chain-extract/3+engine/2";
export const STORE_EXTRACTOR_VERSION = "store-extract/1";

const PRIMARY = /breakfast|sandwich|burger|wrap|bowl|salad|chicken|taco|burrito|sub\b|pizza|egg|platter|meal|combo|biscuit|bagel|quesadilla|nugget|tender|steak|grill|melt|hot dog|roller/i;
const SKIP = /\b(?:drink|soda|coffee|latte|tea|shake|smoothie|juice|water|sauce|dip|dressing|cookie|brownie|donut|doughnut|muffin|pie|sundae|cone|candy|gum|chips?)\b/i;

function num(value: unknown) {
  if (value == null || value === "") return null;
  const parsed = Number(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

type Nutrition = { cal: number | null; p: number | null; c: number | null; f: number | null; fiber: number | null };

type RawItem = {
  name: string;
  price: number | null;
  context: string;
  nutrition: Nutrition | null;
  structured: boolean;
  /** The item's own name, description and section: the only text a daypart is read from when present. */
  ownText?: string;
};

function readStructured(html: string): RawItem[] {
  const out: RawItem[] = [];
  const blocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const walk = (node: unknown, section: string, depth: number) => {
    if (!node || typeof node !== "object" || depth > 14) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, section, depth + 1);
      return;
    }
    const row = node as Record<string, unknown>;
    const type = String(row["@type"] ?? "");
    const here = /menusection/i.test(type) && typeof row.name === "string" ? `${row.name} ${typeof row.description === "string" ? row.description : ""}` : section;
    if (/menuitem/i.test(type) && typeof row.name === "string") {
      const n = (row.nutrition ?? {}) as Record<string, unknown>;
      const nutrition: Nutrition = { cal: num(n.calories), p: num(n.proteinContent), c: num(n.carbohydrateContent), f: num(n.fatContent), fiber: num(n.fiberContent) };
      const offers = row.offers as { price?: unknown } | { price?: unknown }[] | undefined;
      const offer = Array.isArray(offers) ? offers[0] : offers;
      const name = dishName(row.name);
      if (name) {
        out.push({
          name,
          price: num(offer?.price ?? row.price),
          context: `${row.name} ${typeof row.description === "string" ? row.description : ""} ${here}`,
          nutrition: nutrition.cal != null || nutrition.p != null ? nutrition : null,
          structured: true,
        });
      }
    }
    for (const key of ["hasMenu", "hasMenuSection", "hasMenuItem", "itemListElement", "@graph", "mainEntity"]) walk(row[key], here, depth + 1);
  };
  for (const block of blocks) {
    try {
      walk(JSON.parse(block), "", 0);
    } catch {
      // A broken data block is skipped.
    }
  }
  return out;
}

/**
 * The chain's own coverage statement, quoted, when the page makes an explicit,
 * unqualified one. "Participating", "select" or "may vary" anywhere in the
 * statement means it is not a coverage statement.
 */
const COVERAGE_RE = /[^.!?]*\b(?:available|offered|served)\s+(?:at|in)\s+all\s+(?:U\.?\s?S\.?|United States|US)\s+(?:locations|restaurants|stores|shops)[^.!?]*[.!?]?/i;

/** A coverage-like statement with a qualifier: for review, never applied automatically. */
export function qualifiedCoverage(text: string): string | null {
  const m = text.replace(/\s+/g, " ").match(COVERAGE_RE);
  return m && /participat|select|may vary|varies|not available|except/i.test(m[0]) ? m[0].trim().slice(0, 300) : null;
}

export function detectCoverage(text: string, sourceUrl: string): ChainCoverage | null {
  const t = text.replace(/\s+/g, " ");
  const m = t.match(/[^.!?]*\b(?:available|offered|served)\s+(?:at|in)\s+all\s+(?:U\.?\s?S\.?|United States|US)\s+(?:locations|restaurants|stores|shops)[^.!?]*[.!?]?/i);
  if (!m) return null;
  const statement = m[0].trim();
  if (/participat|select|may vary|varies|not available|except/i.test(statement)) return null;
  return { kind: "all_us", statement: statement.slice(0, 300), sourceUrl, recordedBy: `extractor:${CHAIN_EXTRACTOR_VERSION}` };
}

function keyOf(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

function contextFor(text: string, name: string) {
  const at = text.toLowerCase().indexOf(name.toLowerCase());
  if (at < 0) return name;
  // The nearest heading-like text before the item and a short window after it.
  return text.slice(Math.max(0, at - 160), at + name.length + 160);
}

function orderFor(raw: RawItem, pageUrl: string, sourceName: string, retrievedAt: string, listing: Map<string, Order>): Order {
  const own = raw.nutrition;
  const third = listing.get(raw.name.toLowerCase());
  const thirdLine = third?.lines[0];
  const pick = (key: NutrientKey, ownValue: number | null | undefined) => {
    if (ownValue != null) return { value: ownValue, from: "own" as const };
    if (thirdLine && !thirdLine.unknown?.includes(key)) {
      const v = key === "cal" ? thirdLine.cal : key === "p" ? thirdLine.p : key === "c" ? thirdLine.c : key === "f" ? thirdLine.f : thirdLine.fiber;
      if (v != null) return { value: v, from: "listing" as const };
    }
    return { value: null, from: null };
  };
  const cal = pick("cal", own?.cal);
  const p = pick("p", own?.p);
  const c = pick("c", own?.c);
  const f = pick("f", own?.f);
  const fiber = pick("fiber", own?.fiber);
  const unknown = (["cal", "p", "c", "f", "fiber"] as NutrientKey[]).filter((k, i) => [cal, p, c, f, fiber][i].value == null);
  const usedListing = [cal, p, c, f, fiber].some((v) => v.from === "listing");
  const published = cal.value != null && p.value != null;
  const sources: NonNullable<Order["sources"]> = [{ name: sourceName, url: pageUrl, role: "menu", retrievedAt }];
  if (usedListing && third?.sourceUrl) sources.push({ name: "healthyfastfood.org (third-party nutrition)", url: third.sourceUrl, role: "nutrition", retrievedAt: third.retrievedAt });
  return {
    id: keyOf(raw.name).slice(0, 60),
    intent: "hungry",
    title: raw.name,
    minutes: "",
    lines: [
      {
        name: raw.name,
        cal: cal.value ?? 0,
        p: p.value ?? 0,
        c: c.value ?? 0,
        f: f.value ?? 0,
        fiber: fiber.value ?? 0,
        basis: published ? "menu" : "estimate",
        ...(unknown.length ? { unknown } : {}),
      },
    ],
    price: raw.price,
    priceStatus: raw.price == null ? "unavailable" : "listed",
    note: `From ${sourceName}, the chain's own menu.${usedListing ? " Some nutrition from a third-party listing." : ""}`,
    evidence: "OFFICIAL_CHAIN_APPLICABLE",
    identity: "official-domain",
    sourceUrl: pageUrl,
    retrievedAt,
    nutritionStatus: published ? "published" : "unavailable",
    nutritionLabel: published ? "Published nutrition" : "Nutrition unavailable",
    extractorVersion: CHAIN_EXTRACTOR_VERSION,
    sources,
  };
}

/** Raw items into chain items with rules: meal-relevant items only, restrictions read from each item's own text. */
function chainItemsFromRaws(raws: RawItem[], pageUrl: string, sourceName: string, retrievedAt: string, listing: Map<string, Order>, kind: ReturnType<typeof chainKind>, sourceFor?: (raw: RawItem) => string): ChainItem[] {
  const items: ChainItem[] = [];
  const keys = new Set<string>();
  for (const raw of raws) {
    if (SKIP.test(raw.name) && !PRIMARY.test(raw.name)) continue;
    const itemKey = keyOf(raw.name);
    if (!itemKey || keys.has(itemKey)) continue;
    keys.add(itemKey);
    const restrictions = restrictionsFromText(raw.context, kind);
    // A breakfast or late-night limit must be stated for the item itself (its name,
    // description or section), never inferred from nearby page text such as navigation.
    if (raw.ownText !== undefined) {
      const own = restrictionsFromText(raw.ownText, kind).daypart;
      if (own) restrictions.daypart = own;
      else delete restrictions.daypart;
    }
    const rule: ItemRule = { itemKey, scope: { kind: "national" }, ...restrictions };
    items.push({ rule, order: orderFor(raw, sourceFor?.(raw) ?? pageUrl, sourceName, retrievedAt, listing) });
  }
  return items;
}

export type ParsedChainMenu = { items: ChainItem[]; coverage: ChainCoverage | null };

/** Pure: a chain's official menu page into items with rules. */
export function parseChainMenu(html: string, pageUrl: string, slug: string, options: { sourceName?: string; retrievedAt?: string; listing?: Order[] } = {}): ParsedChainMenu {
  const retrievedAt = options.retrievedAt ?? new Date().toISOString();
  const sourceName = options.sourceName ?? new URL(pageUrl).hostname.replace(/^www\./, "");
  const kind = chainKind(slug);
  const text = pageText(html);
  const listing = new Map((options.listing ?? []).map((o) => [o.title.toLowerCase(), o]));

  const raws = readStructured(html);
  const seen = new Set(raws.map((r) => r.name.toLowerCase()));
  for (const dish of extractDishes(html)) {
    if (seen.has(dish.name.toLowerCase())) continue;
    seen.add(dish.name.toLowerCase());
    raws.push({ name: dish.name, price: dish.price, context: contextFor(text, dish.name), nutrition: null, structured: false });
  }

  const items = chainItemsFromRaws(raws, pageUrl, sourceName, retrievedAt, listing, kind);
  return { items, coverage: detectCoverage(text, pageUrl) };
}

export type Fetcher = (url: string) => Promise<{ url: string; status: number; text: string; contentType?: string } | null>;

export async function defaultFetcher(url: string) {
  const { safeFetch } = await import("./safe-fetch.ts");
  try {
    // Application data pages (e.g. Next.js) can be several MB; PDFs need their content type.
    const res = await safeFetch(url, { timeoutMs: 8_000, maxBytes: 4_000_000 });
    return { url: res.url, status: res.status, text: res.text, contentType: res.contentType };
  } catch {
    return null;
  }
}

/** Official menu page candidates on the chain's own domains. */
export function menuCandidates(slug: string) {
  return officialDomains(slug).flatMap((domain) => [`https://www.${domain}/menu`, `https://${domain}/menu`]);
}

export type ChainResearchResult =
  | { status: "saved"; result: SaveVersionResult; sourceUrl: string; items: number; coverage: boolean; research?: SiteResearch }
  | { status: "no_official_domain" }
  | { status: "no_menu_found"; research?: SiteResearch };

/** Engine items (any extraction method) into the chain's raw items, each with the text around it. */
function rawsFromEngine(research: SiteResearch): { raws: RawItem[]; sourceOf: Map<RawItem, string> } {
  const texts = (research.pages ?? []).map((p) => ({ url: p.url, text: pageText(p.text) }));
  const sourceOf = new Map<RawItem, string>();
  const raws: RawItem[] = [];
  for (const item of research.items) {
    const name = dishName(item.name) || item.name.trim();
    if (!name) continue;
    const page = texts.find((t) => t.text.toLowerCase().includes(item.name.toLowerCase()));
    const n = item.nutrition;
    const raw: RawItem = {
      name,
      price: item.price,
      // The item's own category (its section) is the most precise context; the page
      // window is used only without one, so a neighbouring section heading (e.g. a
      // "Breakfast" link in the navigation) cannot restrict an item wrongly.
      context: [item.name, item.description ?? "", item.category ?? "", !item.category && page ? contextFor(page.text, item.name) : ""].join(" "),
      nutrition: n && (n.cal != null || n.p != null) ? { cal: n.cal, p: n.p, c: n.c, f: n.f, fiber: n.fiber } : null,
      structured: item.via !== "html" && item.via !== "item_links",
      ownText: [item.name, item.description ?? "", item.category ?? ""].join(" "),
    };
    raws.push(raw);
    sourceOf.set(raw, page?.url ?? research.menuSources[0] ?? research.site);
  }
  return { raws, sourceOf };
}

/**
 * Researches the chain's official site with the universal engine (DEC-037) and
 * saves the menu as a version (or revalidates the current one). Learned sources
 * are reused for every later run and every location of the chain.
 */
/** A saved menu that today's validator rejects is retired, never kept as current (DEC-037). */
async function retireIfInvalid(slug: string, now?: number) {
  await retireInvalidCurrent(
    slug,
    (items) =>
      validateItems(
        items.map((i) => ({ name: i.name, price: i.price, nutrition: i.published ? { cal: 0, p: null, c: null, f: null, fiber: null, sodium: null } : null, category: null, description: null, via: "html" as const })),
      ).valid.length >= 3,
    now,
  ).catch(() => null);
}

export async function researchChainOfficial(slug: string, options: { fetcher?: Fetcher; listing?: Order[]; now?: number; documents?: boolean } = {}): Promise<ChainResearchResult> {
  const domains = officialDomains(slug);
  if (domains.length === 0) return { status: "no_official_domain" };
  const fetcher = options.fetcher ?? defaultFetcher;
  const retrievedAt = new Date(options.now ?? Date.now()).toISOString();
  const scope = scopeFor({ chainSlug: slug });
  const intel = await loadIntel(scope).catch(() => []);
  const started = Date.now();
  const engineFetcher = async (url: string) => {
    const t = Date.now();
    const page = await fetcher(url);
    return page ? { ...page, ms: Date.now() - t } : null;
  };
  const research = await researchSite(`https://www.${domains[0]}/`, { fetcher: engineFetcher, intel, keepText: true, now: () => Date.now(), documents: options.documents });
  research.ms = Date.now() - started;
  await recordResearch(scope, research, options.now).catch(() => undefined);
  // Official pages, and nutrition documents those pages link to on a content host (DEC-063).
  const linked = new Set(research.linkedDocuments ?? []);
  const sources = research.menuSources.filter((url) => onOfficialDomain(slug, url) || linked.has(url));
  if (!research.stages.validated || sources.length === 0) {
    await recordSourceCheck(`chain:${slug}`, research.site, null, "failed", `engine: ${research.failure ?? "no official menu found"}`).catch(() => undefined);
    await retireIfInvalid(slug, options.now);
    return { status: "no_menu_found", research };
  }
  const engine = rawsFromEngine(research);
  // Items sold only at kosher-certified locations are not part of an ordinary store's menu (DEC-063).
  const raws = engine.raws.filter((raw) => !/^kosher\b/i.test(raw.name));
  const sourceOf = engine.sourceOf;
  const listing = new Map((options.listing ?? []).map((o) => [o.title.toLowerCase(), o]));
  const sourceUrl = sources[0];
  const sourceName = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const items = chainItemsFromRaws(raws, sourceUrl, sourceName, retrievedAt, listing, chainKind(slug), (raw) => sourceOf.get(raw) ?? sourceUrl);
  if (items.length < 3) {
    await retireIfInvalid(slug, options.now);
    return { status: "no_menu_found", research };
  }
  const allText = (research.pages ?? []).map((p) => ({ url: p.url, text: pageText(p.text) }));
  const coverage = allText.map((p) => detectCoverage(p.text, p.url)).find(Boolean) ?? null;
  // The chain's own national serving schedule (breakfast hours etc.), from pages already read (DEC-041).
  const schedule = allText.map((p) => ({ url: p.url, dayparts: chainSchedule(p.text) })).find((x) => Object.keys(x.dayparts).length > 0);
  const result = await saveChainVersion(
    {
      slug,
      sourceUrl,
      sourceName,
      extractorVersion: CHAIN_EXTRACTOR_VERSION,
      retrievedAt,
      // An extracted statement may add coverage; its absence never removes a reviewed record.
      ...(coverage ? { coverage } : {}),
      items,
    },
    options.now,
  );
  if (schedule) await recordChainSchedule(slug, schedule.dayparts, schedule.url);
  const qualified = coverage ? null : allText.map((p) => qualifiedCoverage(p.text)).find(Boolean);
  if (qualified) await openReview("qualified_coverage", { slug }, `Qualified coverage statement: "${qualified}"`, [sourceUrl]);
  return { status: "saved", result, sourceUrl, items: items.length, coverage: Boolean(coverage), research };
}

/** Extractor version of menus read by the browser-based reader (scripts/chain-browser, DEC-066). */
export const BROWSER_EXTRACTOR_VERSION = `${CHAIN_EXTRACTOR_VERSION}+browser/1`;

/**
 * Saves a chain menu read by the browser-based reader (DEC-066): for chain sites that build their
 * menu in the browser from their own menu service (Popeyes, Burger King ...), the reader opens the
 * official menu pages, captures the data those pages receive and reads it with the same structured
 * reader. Items go through the same filters and validation as any chain menu. `sourceUrl` is the
 * official menu page the items were shown on.
 */
export async function saveBrowserChainMenu(
  slug: string,
  found: { name: string; price: number | null; nutrition: Nutrition | null; category: string | null; description: string | null; pageUrl: string }[],
  options: { now?: number } = {},
): Promise<{ status: "saved"; items: number } | { status: "not_official" | "too_few" }> {
  const official = found.filter((item) => onOfficialDomain(slug, item.pageUrl));
  if (official.length === 0) return { status: "not_official" };
  const retrievedAt = new Date(options.now ?? Date.now()).toISOString();
  const sourceOf = new Map<RawItem, string>();
  const raws: RawItem[] = official
    .filter((item) => !/^kosher\b/i.test(item.name))
    .map((item) => {
      const raw: RawItem = {
        name: dishName(item.name) || item.name.trim(),
        price: item.price,
        context: [item.name, item.description ?? "", item.category ?? ""].join(" "),
        nutrition: item.nutrition,
        structured: true,
        ownText: [item.name, item.description ?? "", item.category ?? ""].join(" "),
      };
      sourceOf.set(raw, item.pageUrl);
      return raw;
    });
  const sourceUrl = official[0].pageUrl;
  const sourceName = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const items = chainItemsFromRaws(raws, sourceUrl, sourceName, retrievedAt, new Map(), chainKind(slug), (raw) => sourceOf.get(raw) ?? sourceUrl);
  if (items.length < 3) return { status: "too_few" };
  await saveChainVersion({ slug, sourceUrl, sourceName, extractorVersion: BROWSER_EXTRACTOR_VERSION, retrievedAt, items }, options.now);
  return { status: "saved", items: items.length };
}

// ---------------------------------------------------------------------------
// Official store pages (OC-6 §1, DEC-031): store directory entries, location
// menus and ordering pages on the chain's own domain. Each one is evidence for
// its own store and a sample that can corroborate the chain's menu elsewhere.

/** A store-specific page on the chain's official domain (not the home page or the generic menu). */
export function isStorePage(slug: string, url: string | undefined | null) {
  if (!url || !onOfficialDomain(slug, url)) return false;
  const path = new URL(url).pathname.replace(/\/+$/, "").toLowerCase();
  if (!path || path === "/menu" || path === "/en-us" || path === "/en-us/menu") return false;
  return /\d|store|location|restaurant|shop|order/.test(path);
}

const STORE_CAPABILITY: [Capability, RegExp][] = [
  ["made_to_order", /made[- ]to[- ]order|built[- ]to[- ]order|\bkitchen\b|order (?:at|from) the touchscreen/i],
  ["roller_grill", /roller[- ]grill|hot dogs?\b/i],
  ["pizza", /\bpizza\b/i],
  ["bakery", /\bbakery\b|fresh(?:ly)?[- ]baked/i],
  ["hot_food", /\bhot (?:food|foods|case|breakfast)\b/i],
  ["fryer", /\bfried chicken\b|\bwings\b|\bfries\b/i],
  ["fresh_case", /fresh (?:case|food case|grab)|grab[- ]and[- ]go/i],
];

/** Capabilities a store page says the store has. Positive-only: an unmentioned capability stays unknown. */
export function storeCapabilities(text: string): Capability[] {
  return STORE_CAPABILITY.filter(([, re]) => re.test(text)).map(([cap]) => cap);
}

/** The store's state from its address on the page ("…, Media, PA 19063"). */
export function storeState(text: string) {
  const m = text.match(/,\s*([A-Z]{2})\s+\d{5}(?:-\d{4})?\b/);
  return m ? stateCode(m[1]) : null;
}

export type StoreResearchResult =
  | { status: "not_store_page" | "fetch_failed" | "off_domain" | "no_chain_menu" | "robots_disallowed" }
  | { status: "identity_only" | "saved"; matched: number; unmatched: number; capabilities: Capability[]; state: string | null; reviews: number };

/** Chain menu items a store page lists (JSON-LD, page dishes, item-link grids), by item key. */
function storeMenuMatches(html: string, url: string, chainKeys: Set<string>) {
  const names = [...readStructured(html).map((r) => r.name), ...extractDishes(html).map((d) => d.name), ...linkedItems(html, url).map((i) => i.name)];
  const seen = new Set<string>();
  const matched: string[] = [];
  let unmatched = 0;
  for (const name of names) {
    const key = keyOf(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (chainKeys.has(key)) matched.push(key);
    else if (!SKIP.test(name)) unmatched += 1;
  }
  return { matched, unmatched };
}

/**
 * Measures a chain's official store directory (diagnostics for the benchmark):
 * how many store pages its sitemaps list, how many name a state, and whether
 * sample store pages carry coordinates, an address state and chain menu items.
 */
export async function probeStoreDirectory(slug: string, options: { fetcher?: Fetcher } = {}) {
  const started = Date.now();
  const domains = officialDomains(slug);
  if (domains.length === 0) return { chain: slug, status: "no_official_domain" as const };
  const fetcher = options.fetcher ?? defaultFetcher;
  const engineFetcher = async (url: string) => {
    const t = Date.now();
    const page = await fetcher(url);
    return page ? { ...page, ms: Date.now() - t } : null;
  };
  const dir = await storeDirectory(`https://www.${domains[0]}/`, engineFetcher, { timeBudgetMs: 15_000, maxSitemaps: 5 });
  const menu = await currentChainMenu(slug).catch(() => null);
  const chainKeys = new Set((menu?.items ?? []).map((i) => i.rule.itemKey));
  const picks = dir.urls.length ? [dir.urls[0], dir.urls[Math.floor(dir.urls.length / 2)]].filter((u, i, a) => a.indexOf(u) === i) : [];
  const samples = [];
  for (const u of picks) {
    if (Date.now() - started > 25_000) break;
    if (!(await robotsAllow(u.url, fetcher))) {
      samples.push({ url: u.url, status: "robots" as const });
      continue;
    }
    const page = await fetcher(u.url);
    if (!page || page.status >= 400 || !page.text) {
      samples.push({ url: u.url, status: page?.status ?? null });
      continue;
    }
    const facts = storePageFacts(page.text);
    const { matched, unmatched } = storeMenuMatches(page.text, page.url, chainKeys);
    samples.push({ url: page.url, status: page.status, geo: Boolean(facts.geo), state: storeState(facts.text), matched: matched.length, unmatched });
  }
  return {
    chain: slug,
    status: dir.urls.length ? ("stores_found" as const) : ("no_store_directory" as const),
    stores: dir.urls.length,
    withState: dir.urls.filter((u) => u.state).length,
    robots: dir.robots,
    sitemaps: dir.log.slice(0, 10),
    examples: dir.urls.slice(0, 3).map((u) => u.url),
    chainMenuItems: chainKeys.size,
    samples,
    ms: Date.now() - started,
  };
}

/** Reads one store's own official page; stores identity, state, capabilities and (when it is a menu) its items. */
export async function researchStorePage(slug: string, place: { id: string; website?: string }, options: { fetcher?: Fetcher; now?: number } = {}): Promise<StoreResearchResult> {
  if (!isStorePage(slug, place.website)) return { status: "not_store_page" };
  const fetcher = options.fetcher ?? defaultFetcher;
  if (!(await robotsAllow(place.website as string, fetcher, options.now))) {
    await recordSourceCheck(`store:${slug}:${place.id}`, place.website as string, null, "failed", "disallowed by robots.txt").catch(() => undefined);
    return { status: "robots_disallowed" };
  }
  const page = await fetcher(place.website as string);
  if (!page || page.status >= 400 || !page.text) {
    await recordSourceCheck(`store:${slug}:${place.id}`, place.website as string, null, "failed").catch(() => undefined);
    return { status: "fetch_failed" };
  }
  if (!onOfficialDomain(slug, page.url)) return { status: "off_domain" };
  const menu = await currentChainMenu(slug, options.now);
  if (!menu) return { status: "no_chain_menu" };
  const now = options.now ?? Date.now();
  const checkedAt = new Date(now).toISOString();
  const text = pageText(page.text);
  const state = storeState(text);
  const capabilities = chainKind(slug) === "convenience" ? storeCapabilities(text) : [];

  // The store's own page ties it to the chain (official locator).
  await rememberLocation({ placeId: place.id, slug, identity: "official_locator", identitySourceUrl: page.url, state, status: "unconfirmed", reason: "store_page" });
  if (capabilities.length) await recordCapabilities(place.id, slug, capabilities, page.url, checkedAt);
  // The store's own serving hours (breakfast, late night, regular menu start) override the chain's.
  const dayparts = storeDayparts(text);
  if (Object.keys(dayparts).length) await recordDayparts(place.id, slug, dayparts, page.url);

  const chainKeys = new Set(menu.items.map((i) => i.rule.itemKey));
  const { matched, unmatched } = storeMenuMatches(page.text, page.url, chainKeys);
  if (matched.length < 3) return { status: "identity_only", matched: matched.length, unmatched, capabilities, state, reviews: 0 };

  const fingerprint = await sha256Hex(JSON.stringify({ matched: [...matched].sort(), unmatched }));
  await saveLocationMenu({ placeId: place.id, slug, sourceUrl: page.url, sourceName: new URL(page.url).hostname.replace(/^www\./, ""), fingerprint, extractorVersion: STORE_EXTRACTOR_VERSION, state, itemKeys: matched, unmatched, checkedAt });

  let reviews = 0;
  if (unmatched > matched.length) {
    await openReview("location_menu_mismatch", { slug, placeId: place.id }, `Store page lists ${unmatched} items not on the chain menu version ${menu.version.versionId} (${matched.length} matched). Franchise variation or an outdated chain version.`, [page.url, menu.version.sourceUrl]);
    reviews += 1;
  }
  // Disagreement between official store pages about an unrestricted item is genuinely ambiguous.
  const { conflicts } = computeSupport([...chainKeys], await locationSamples(slug), now);
  const unrestricted = new Map(menu.items.filter((i) => !i.rule.participating && !i.rule.limitedTime && !i.rule.requires?.length).map((i) => [i.rule.itemKey, i.order.title]));
  for (const c of conflicts.filter((c) => unrestricted.has(c.itemKey)).slice(0, 10)) {
    await openReview("mixed_availability", { slug, itemKey: c.itemKey }, `${unrestricted.get(c.itemKey)}: on ${c.offering} of ${c.sampled} official store menus in ${c.state}; the chain menu states no restriction.`, [menu.version.sourceUrl]);
    reviews += 1;
  }
  return { status: "saved", matched: matched.length, unmatched, capabilities, state, reviews };
}
