import type { Order } from "../data/stops.ts";
import { deniedHost, discoverMenuUrls, ownedSource } from "./source-discovery.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import type { MenuEvidence, MenuResearch } from "./menu-intel.ts";

export type StageLog = {
  stage: string;
  ms: number;
  ok: boolean;
  detail: string;
};

type FoundDish = { name: string; price: number | null };

const FOOD = /chicken|beef|turkey|salmon|gyro|souvlaki|salad|sandwich|burger|steak|wrap|taco|bowl|platter|hero|sub|tuna|shrimp|lamb|pork|wing|grill|pasta|pizza|omelet|bagel|brisket|pastrami|fish|cod|tilapia|meatball|sausage|kebab|kabob|shawarma|falafel|cutlet|rib|brisket|pho|ramen|noodle|gyro/i;

function ticksToUsd(ticks: unknown) {
  const value = Number(ticks);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value / 1e10;
}

export function safeHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0)/.test(host)) return null;
    if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(host)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function flatten(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&rsquo;|'|&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function keepName(name: string) {
  const words = name
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => !/^(main|menu)$/i.test(word));
  const clean = (words.length > 5 ? "" : words.join(" ")).trim();
  if (clean.length < 4 || clean.length > 62) return "";
  if (!/[A-Za-z]{3}/.test(clean)) return "";
  if (/[{}<>:;=#]|class=|function |nav-scroll|style=|drop-down|site-wrapper|clearfix|href=|https?:|unicode|font-family|setAttribute|subtree|aria-/i.test(clean)) return "";
  if (/^(butter|lemon|bread|rice|extra|side)$/i.test(clean)) return "";
  if (/\b(coffee|tea|juice|soda|cola|sprite|water|milk)\b|copyright|privacy|gift card|hours/i.test(clean)) return "";
  return clean;
}

export function extractDishes(html: string): FoundDish[] {
  const found = new Map<string, FoundDish>();
  const add = (name: string, price: number | null) => {
    const clean = keepName(name);
    if (!clean) return;
    const priced = price != null && Number.isFinite(price) && price > 0 && price <= 200 ? price : null;
    if (/\b(mix & match|add to|download|hold up|any \d|for just)\b|^fav\b/i.test(clean)) return;
    if (/^\d/.test(clean) && !FOOD.test(clean)) return;
    if (priced == null && !FOOD.test(clean)) return;
    const key = clean.toLowerCase();
    if (!found.has(key)) found.set(key, { name: clean, price: priced });
  };
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const row = node as Record<string, unknown>;
    const type = String(row["@type"] ?? "");
    if (/menuitem|product/i.test(type) && typeof row.name === "string") {
      const offers = row.offers as { price?: unknown } | { price?: unknown }[] | undefined;
      const offer = Array.isArray(offers) ? offers[0] : offers;
      const price = Number(offer?.price ?? row.price ?? 0);
      add(row.name, Number.isFinite(price) && price > 0 ? price : null);
    }
    for (const key of ["hasMenuSection", "hasMenuItem", "itemListElement", "@graph", "mainEntity"]) walk(row[key]);
  };
  const blocks = html.match(/<script[^>]*type=["'][^"']*json[^"']*["'][^>]*>[\s\S]*?<\/script>/gi) ?? [];
  for (const block of blocks) {
    const json = block.replace(/<script[^>]*>/i, "").replace(/<\/script>/i, "").trim();
    try {
      walk(JSON.parse(json));
    } catch {
      // A broken data block is skipped. The visible menu text is still read.
    }
  }
  const bits = html.match(/<(?:li|h[23])[^>]*>[\s\S]*?<\/(?:li|h[23])>/gi) ?? [];
  for (const bit of bits) {
    const text = bit.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const price = Number(text.match(/\$\s?(\d{1,3}(?:\.\d{2})?)/)?.[1]);
    add(text.replace(/\$\s?\d{1,3}(?:\.\d{2})?/, ""), Number.isFinite(price) ? price : null);
  }
  for (const line of html.split(/\n+/)) {
    const clean = line.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (/\b(is|are|was|were|our|we)\b/i.test(clean)) continue;
    add(clean, null);
  }
  const text = flatten(html);
  const caps = /(\d{1,3}\.\d{2})\s+([A-Z][A-Z0-9&'.,\- ]{3,55}?)(?=\s+\d{1,3}\.\d{2}\b)/g;
  const dollar = /\$\s?(\d{1,3}(?:\.\d{2})?)/g;
  let match: RegExpExecArray | null;
  while ((match = caps.exec(text))) add(match[2], Number(match[1]));
  while ((match = dollar.exec(text))) {
    const before = text.slice(Math.max(0, match.index - 60), match.index);
    const phrase = before.match(/([A-Z][A-Za-z0-9'&.\-]+(?:\s+[A-Za-z0-9'&.\-]+){0,5})\s*$/);
    if (phrase) add(phrase[1], Number(match[1]));
  }
  return [...found.values()].slice(0, 40);
}

function toOrders(dishes: FoundDish[], evidence: MenuEvidence, pageUrl: string): Order[] {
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
        basis: "estimate" as const,
      },
    ],
    price: dish.price,
    priceStatus: dish.price ? "verified" as const : "unavailable" as const,
    nutritionStatus: "unavailable" as const,
    evidence,
    sourceUrl: pageUrl,
    note: `${evidence === "VERIFIED_OFFICIAL_MENU" ? "Official menu" : "Secondary menu"}. ${pageUrl}`,
  }));
}

function mentionsBusiness(text: string, name: string) {
  const tokens = name.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3);
  const hay = text.toLowerCase();
  return tokens.some((token) => hay.includes(token));
}

async function fetchPage(url: string) {
  const started = Date.now();
  const response = await fetch(url, {
    headers: { Accept: "text/html,application/pdf", "User-Agent": "GasStationGains/1.0" },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
  });
  const raw = response.ok ? (await response.text()).slice(0, 1_000_000) : "";
  const type = response.headers.get("content-type") ?? "";
  const html = /pdf/i.test(type) || /\.pdf(\?|$)/i.test(url) ? pdfToText(raw) : raw;
  return { url, status: response.status, ms: Date.now() - started, html };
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
    if (/[A-Za-z]{3}/.test(text)) lines.push(text);
  }
  return lines.join("\n");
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
    else if (/toasttab|chownow|squareup\.com\/store|olo\.com|doordash\.com\/store|ubereats\.com|grubhub\.com|menufy|\/order|online-order/i.test(safe)) order.push(safe);
  }
  return { order: [...new Set(order)].slice(0, 4), pdf: [...new Set(pdf)].slice(0, 3) };
}

function outputText(payload: unknown) {
  const chunks: string[] = [];
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    const row = value as { text?: string; content?: unknown; output?: unknown };
    if (typeof row.text === "string") chunks.push(row.text);
    if (row.content) walk(row.content);
    if (row.output) walk(row.output);
  };
  walk((payload as { output?: unknown }).output);
  return chunks.join("\n");
}

async function findMenuPages(place: DiscoveredPlace, log: StageLog[]) {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) {
    log.push({ stage: "menu-url-search", ms: 0, ok: false, detail: "XAI_API_KEY missing" });
    return { urls: [] as string[], costUsd: 0 };
  }
  const started = Date.now();
  try {
    const response = await fetch("https://api.x.ai/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "grok-4.7",
        input: [
          {
            role: "user",
            content: `Return JSON only: {"pages":[{"url":"","kind":"official|menu|ordering|pdf|directory"}]} with at most 6 pages that list food sold by this exact business. Search the name with the town, the address, and the words menu, order, and pdf. Do not estimate nutrition. Do not invent a URL.\nName: ${place.name}\nAddress: ${place.detail}`,
          },
        ],
        tools: [{ type: "web_search" }],
      }),
      signal: AbortSignal.timeout(20000),
    });
    const payload = (await response.json()) as {
      usage?: { cost_in_usd_ticks?: number; server_side_tool_usage_details?: { web_search_calls?: number } };
    };
    const costUsd = ticksToUsd(payload.usage?.cost_in_usd_ticks);
    const searches = payload.usage?.server_side_tool_usage_details?.web_search_calls ?? 0;
    const text = outputText(payload);
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    let urls: string[] = [];
    if (start >= 0 && end > start) {
      const parsed = JSON.parse(text.slice(start, end + 1)) as { pages?: { url?: string }[] };
      urls = (parsed.pages ?? []).map((page) => safeHttpUrl(page.url)).filter((url): url is string => Boolean(url));
    }
    log.push({
      stage: "menu-url-search",
      ms: Date.now() - started,
      ok: response.ok && urls.length > 0,
      detail: `status ${response.status}, searches ${searches}, urls ${urls.length}, $${costUsd.toFixed(4)}`,
    });
    return { urls, costUsd };
  } catch (error) {
    log.push({
      stage: "menu-url-search",
      ms: Date.now() - started,
      ok: false,
      detail: error instanceof Error ? `${error.name}: ${error.message}` : "search failed",
    });
    return { urls: [] as string[], costUsd: 0 };
  }
}

function chooseBest(
  pages: { url: string; status: number; ms: number; html: string }[],
  place: DiscoveredPlace,
  log: StageLog[],
  known: string | null,
) {
  let best: { url: string; dishes: FoundDish[]; official: boolean } | null = null;
  for (const page of pages) {
    if (!page?.html) continue;
    if (deniedHost(page.url) || !ownedSource(page.url, place.name, known)) continue;
    const dishes = extractDishes(page.html);
    const aboutThisPlace = mentionsBusiness(flatten(page.html), place.name);
    log.push({
      stage: "extract",
      ms: page.ms,
      ok: dishes.length >= 1 && aboutThisPlace,
      detail: `${page.status} ${page.url} dishes ${dishes.length} identity ${aboutThisPlace}`,
    });
    if (!aboutThisPlace || dishes.length < 1) continue;
    const official = known != null && new URL(page.url).hostname === new URL(known).hostname;
    if (!best || dishes.length > best.dishes.length) best = { url: page.url, dishes, official };
  }
  return best;
}

function menuResult(
  best: { url: string; dishes: FoundDish[]; official: boolean },
  log: StageLog[],
  costUsd: number,
): MenuResearch & { costUsd: number; log: StageLog[] } {
  const evidence: MenuEvidence = best.official ? "VERIFIED_OFFICIAL_MENU" : "SOURCED_SECONDARY_MENU";
  return {
    evidence,
    orders: toOrders(best.dishes, evidence, best.url),
    note: `${best.dishes.length} items read from ${best.url}. Nutrition is calculated from the dish, not printed on that page.`,
    sourceUrl: best.url,
    costUsd,
    log,
  };
}

export async function researchStaged(place: DiscoveredPlace): Promise<MenuResearch & { costUsd: number; log: StageLog[] }> {
  const log: StageLog[] = [];
  const known = safeHttpUrl(place.website);
  const extras: string[] = [];
  if (known) {
    const origin = new URL(known).origin;
    for (const path of ["/menu", "/our-menu", "/menus", "/order"]) {
      const url = safeHttpUrl(`${origin}${path}`);
      if (url && url !== known) extras.push(url);
    }
  }
  const earlyUrls = [...new Set([known, ...extras].filter((url): url is string => Boolean(url)))].slice(0, 6);
  const pull = async (url: string) => {
    try {
      return await fetchPage(url);
    } catch (error) {
      log.push({
        stage: "fetch",
        ms: 0,
        ok: false,
        detail: `${url} ${error instanceof Error ? error.name : "failed"}`,
      });
      return null;
    }
  };
  const earlyPages = (await Promise.all(earlyUrls.map(pull))).filter((page): page is NonNullable<typeof page> => Boolean(page));
  const more: string[] = [];
  for (const page of earlyPages) {
    if (!page.html) continue;
    const links = linkedPages(page.html, page.url);
    more.push(...links.order, ...links.pdf);
  }
  const seen = new Set(earlyUrls);
  const extraPages = (await Promise.all([...new Set(more)].filter((url) => !seen.has(url)).slice(0, 6).map(pull))).filter(
    (page): page is NonNullable<typeof page> => Boolean(page),
  );
  const earlyBest = chooseBest([...earlyPages, ...extraPages], place, log, known);
  if (earlyBest) {
    log.push({ stage: "direct", ms: 0, ok: true, detail: `${earlyBest.dishes.length} items from the site, ordering page, or PDF` });
    return menuResult(earlyBest, log, 0);
  }
  const discovered = await discoverMenuUrls(place);
  log.push({
    stage: "source-search",
    ms: 0,
    ok: discovered.urls.length > 0,
    detail: `status ${discovered.status} ${discovered.town || "no town"} urls ${discovered.urls.length}`,
  });
  const discoveredPages = (
    await Promise.all(discovered.urls.filter((url) => !seen.has(url)).map(pull))
  ).filter((page): page is NonNullable<typeof page> => Boolean(page));
  const discoveredBest = chooseBest(discoveredPages, place, log, known);
  if (discoveredBest) return menuResult(discoveredBest, log, 0);
  const found = await findMenuPages(place, log);
  for (const url of more) seen.add(url);
  const moreUrls = found.urls.filter((url) => !seen.has(url)).slice(0, 6);
  const morePages = await Promise.all(
    moreUrls.map(async (url) => {
      try {
        return await fetchPage(url);
      } catch (error) {
        log.push({
          stage: "fetch",
          ms: 0,
          ok: false,
          detail: `${url} ${error instanceof Error ? error.name : "failed"}`,
        });
        return null;
      }
    }),
  );
  const best = chooseBest(morePages.filter((page): page is NonNullable<typeof page> => Boolean(page)), place, log, known);
  if (!best) {
    return {
      evidence: "INSUFFICIENT_INFORMATION",
      orders: [],
      note: "No readable menu on the restaurant site yet.",
      costUsd: found.costUsd,
      log,
    };
  }
  return menuResult(best, log, found.costUsd);
}
