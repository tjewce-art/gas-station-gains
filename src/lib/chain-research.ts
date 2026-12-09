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
 * - Coverage is recorded only from an explicit, unqualified statement on the
 *   chain's own page ("available at all U.S. locations"). Anything else leaves
 *   coverage unstated, so national items stay unconfirmed until a reviewed
 *   coverage record exists (scripts/chain-facts.mjs).
 * - Third-party nutrition (the chain listing) may fill gaps, labelled as its own
 *   source. It never decides whether an item is on the menu or applies here.
 */
import { restrictionsFromText, type ItemRule } from "./chain-rules.ts";
import { saveChainVersion, type ChainCoverage, type ChainItem, type SaveVersionResult } from "./chain-store.ts";
import { chainKind, officialDomains, onOfficialDomain } from "./chains.ts";
import { dishName, extractDishes, pageText } from "./menu-extract.ts";
import type { NutrientKey, Order } from "./order.ts";

/** Bumped whenever extraction changes what is read from a page. Stored with each version. */
export const CHAIN_EXTRACTOR_VERSION = "chain-extract/1";

const PRIMARY = /breakfast|sandwich|burger|wrap|bowl|salad|chicken|taco|burrito|sub\b|pizza|egg|platter|meal|combo|biscuit|bagel|quesadilla|nugget|tender|steak|grill|melt|hot dog|roller/i;
const SKIP = /\b(?:drink|soda|coffee|latte|tea|shake|smoothie|juice|water|sauce|dip|dressing|cookie|brownie|donut|doughnut|muffin|pie|sundae|cone|candy|gum|chips?)\b/i;

function num(value: unknown) {
  if (value == null || value === "") return null;
  const parsed = Number(String(value).replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

type Nutrition = { cal: number | null; p: number | null; c: number | null; f: number | null; fiber: number | null };

type RawItem = { name: string; price: number | null; context: string; nutrition: Nutrition | null; structured: boolean };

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
    sources,
  };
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

  const items: ChainItem[] = [];
  const keys = new Set<string>();
  for (const raw of raws) {
    if (SKIP.test(raw.name) && !PRIMARY.test(raw.name)) continue;
    const itemKey = keyOf(raw.name);
    if (!itemKey || keys.has(itemKey)) continue;
    keys.add(itemKey);
    const restrictions = restrictionsFromText(raw.context, kind);
    const rule: ItemRule = { itemKey, scope: { kind: "national" }, ...restrictions };
    items.push({ rule, order: orderFor(raw, pageUrl, sourceName, retrievedAt, listing) });
  }
  return { items, coverage: detectCoverage(text, pageUrl) };
}

export type Fetcher = (url: string) => Promise<{ url: string; status: number; text: string } | null>;

async function defaultFetcher(url: string) {
  const { safeFetch } = await import("./safe-fetch.ts");
  try {
    const res = await safeFetch(url, { timeoutMs: 10_000 });
    return { url: res.url, status: res.status, text: res.text };
  } catch {
    return null;
  }
}

/** Official menu page candidates on the chain's own domains. */
export function menuCandidates(slug: string) {
  return officialDomains(slug).flatMap((domain) => [`https://www.${domain}/menu`, `https://${domain}/menu`]);
}

export type ChainResearchResult =
  | { status: "saved"; result: SaveVersionResult; sourceUrl: string; items: number; coverage: boolean }
  | { status: "no_official_domain" | "no_menu_found" };

/** Reads the chain's official menu and saves it as a version (or revalidates the current one). */
export async function researchChainOfficial(slug: string, options: { fetcher?: Fetcher; listing?: Order[]; now?: number } = {}): Promise<ChainResearchResult> {
  const candidates = menuCandidates(slug);
  if (candidates.length === 0) return { status: "no_official_domain" };
  const fetcher = options.fetcher ?? defaultFetcher;
  const retrievedAt = new Date(options.now ?? Date.now()).toISOString();
  for (const url of candidates) {
    const page = await fetcher(url);
    if (!page || page.status >= 400 || !page.text) continue;
    // The final URL after redirects must still be the chain's own domain.
    if (!onOfficialDomain(slug, page.url)) continue;
    const parsed = parseChainMenu(page.text, page.url, slug, { retrievedAt, listing: options.listing });
    if (parsed.items.length < 3) continue;
    const result = await saveChainVersion(
      {
        slug,
        sourceUrl: page.url,
        sourceName: new URL(page.url).hostname.replace(/^www\./, ""),
        extractorVersion: CHAIN_EXTRACTOR_VERSION,
        retrievedAt,
        // An extracted statement may add coverage; its absence never removes a reviewed record.
        ...(parsed.coverage ? { coverage: parsed.coverage } : {}),
        items: parsed.items,
      },
      options.now,
    );
    return { status: "saved", result, sourceUrl: page.url, items: parsed.items.length, coverage: Boolean(parsed.coverage) };
  }
  return { status: "no_menu_found" };
}
