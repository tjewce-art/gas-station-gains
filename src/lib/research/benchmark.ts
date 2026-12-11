/**
 * Real-world research benchmark (OC-7 §14). Runs on the deployed beta, where the
 * network can reach chain sites (this development session cannot). Measures, per
 * chain: official menu and nutrition page accessibility, structured data, PDFs,
 * JavaScript rendering need, robots.txt rules, extracted items, latency, and what
 * GSG's own research then stores. Nothing here is a legal review of source rights:
 * robots.txt and terms are recorded as evidence for that review (EVD-04).
 */
import { parseChainMenu } from "../chain-research.ts";
import { officialDomains } from "../chains.ts";
import { extractDishes, pageText } from "../menu-extract.ts";
import { pathAllowed, robotsDisallows, robotsRules } from "../robots.ts";

/** About 30 chains across fast food, fast casual, coffee, sandwiches, pizza, smoothies and convenience stores. */
export const BENCHMARK_CHAINS = [
  "mcdonalds", "burger-king", "wendys", "chickfila", "taco-bell", "popeyes", "kfc", "sonic", "whataburger", "raising-canes",
  "chipotle", "panera", "qdoba", "panda-express", "sweetgreen", "cava",
  "starbucks", "dunkin",
  "subway", "jersey-mikes",
  "dominos", "pizza-hut",
  "smoothie-king", "tropical-smoothie",
  "wawa", "sheetz", "seven", "circle-k", "caseys", "quiktrip", "racetrac",
] as const;

export type Fetched = { url: string; status: number; text: string; contentType?: string; ms: number } | null;
export type BenchFetcher = (url: string) => Promise<Fetched>;

export type PageAnalysis = {
  bytes: number;
  textChars: number;
  menuItemsStructured: number;
  nutritionStructured: number;
  dishesExtracted: number;
  pdfLinks: string[];
  nutritionLinks: string[];
  /** Page likely needs a browser to show its menu (little text, app shell, or an explicit notice). */
  jsRequired: boolean;
  embeddedData: string[];
};

export function analyzePage(html: string, pageUrl: string): PageAnalysis {
  const text = pageText(html);
  const links = [...html.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => {
    try {
      return new URL(m[1], pageUrl).toString();
    } catch {
      return "";
    }
  }).filter(Boolean);
  const embedded: string[] = [];
  if (/__NEXT_DATA__/.test(html)) embedded.push("next_data");
  if (/__NUXT__/.test(html)) embedded.push("nuxt");
  if (/window\.__(?:INITIAL|PRELOADED)_STATE__/.test(html)) embedded.push("initial_state");
  if (/application\/ld\+json/i.test(html)) embedded.push("json_ld");
  const scripts = (html.match(/<script/gi) ?? []).length;
  const jsRequired = /enable javascript|requires javascript|you need to enable javascript/i.test(text) || (text.length < 1500 && scripts > 5) || /<div id=["'](?:root|app|__next)["']>\s*<\/div>/i.test(html);
  return {
    bytes: html.length,
    textChars: text.length,
    menuItemsStructured: (html.match(/"@type"\s*:\s*"MenuItem"/gi) ?? []).length,
    nutritionStructured: (html.match(/"@type"\s*:\s*"NutritionInformation"/gi) ?? []).length,
    dishesExtracted: extractDishes(html).length,
    pdfLinks: [...new Set(links.filter((l) => /\.pdf(\?|$)/i.test(l)))].slice(0, 5),
    nutritionLinks: [...new Set(links.filter((l) => /nutrition|allergen/i.test(l)))].slice(0, 5),
    jsRequired,
    embeddedData: embedded,
  };
}

export type ChainBenchmark = {
  chain: string;
  domains: string[];
  robots: { fetched: boolean; disallowed: string[] };
  menu: { url: string; status: number; finalUrl: string; onOfficial: boolean; ms: number; analysis: PageAnalysis | null; itemsParsed: number; withNutrition: number; restricted: number } | null;
  nutrition: { url: string; status: number; ms: number; analysis: PageAnalysis | null } | null;
  verdict: "readable_with_nutrition" | "readable_menu_only" | "needs_browser" | "blocked" | "robots_disallowed" | "unreachable" | "no_domain";
  notes: string[];
};

export async function probeChain(slug: string, fetcher: BenchFetcher): Promise<ChainBenchmark> {
  const domains = officialDomains(slug);
  const out: ChainBenchmark = { chain: slug, domains, robots: { fetched: false, disallowed: [] }, menu: null, nutrition: null, verdict: "no_domain", notes: [] };
  if (domains.length === 0) return out;
  const base = `https://www.${domains[0]}`;
  const robots = await fetcher(`${base}/robots.txt`);
  let rules = { disallow: [] as string[], allow: [] as string[] };
  if (robots && robots.status < 400) {
    rules = robotsRules(robots.text);
    out.robots = { fetched: true, disallowed: robotsDisallows(robots.text, ["/menu", "/nutrition", "/stores", "/locations", "/order"]) };
  }
  // The benchmark obeys robots.txt like research does: a disallowed page is not read.
  if (!pathAllowed(rules, "/menu")) {
    out.verdict = "robots_disallowed";
    out.notes.push("robots.txt disallows /menu: not read");
    return out;
  }
  for (const url of [`${base}/menu`, `https://${domains[0]}/menu`]) {
    const page = await fetcher(url);
    if (!page) continue;
    const onOfficial = domains.some((d) => {
      try {
        const host = new URL(page.url).hostname;
        return host === d || host.endsWith(`.${d}`);
      } catch {
        return false;
      }
    });
    const analysis = page.status < 400 && page.text ? analyzePage(page.text, page.url) : null;
    const parsed = analysis && onOfficial ? parseChainMenu(page.text, page.url, slug) : { items: [] };
    out.menu = {
      url,
      status: page.status,
      finalUrl: page.url,
      onOfficial,
      ms: page.ms,
      analysis,
      itemsParsed: parsed.items.length,
      withNutrition: parsed.items.filter((i) => i.order.nutritionStatus === "published").length,
      restricted: parsed.items.filter((i) => i.rule.participating || i.rule.limitedTime || i.rule.daypart).length,
    };
    if (page.status < 400) break;
  }
  const nutritionUrl = out.menu?.analysis?.nutritionLinks[0] ?? `${base}/nutrition`;
  const nutPath = (() => {
    try {
      return new URL(nutritionUrl).pathname;
    } catch {
      return "/";
    }
  })();
  const nut = pathAllowed(rules, nutPath) ? await fetcher(nutritionUrl) : null;
  if (nut) out.nutrition = { url: nutritionUrl, status: nut.status, ms: nut.ms, analysis: nut.status < 400 && nut.text ? analyzePage(nut.text, nut.url) : null };

  const m = out.menu;
  if (!m) out.verdict = "unreachable";
  else if (m.status === 401 || m.status === 403 || m.status === 429) out.verdict = "blocked";
  else if (m.status >= 400) out.verdict = "unreachable";
  else if (m.itemsParsed >= 3 && m.withNutrition >= 3) out.verdict = "readable_with_nutrition";
  else if (m.itemsParsed >= 3) out.verdict = "readable_menu_only";
  else out.verdict = m.analysis?.jsRequired ? "needs_browser" : "unreachable";
  if (out.robots.disallowed.length) out.notes.push(`robots.txt disallows ${out.robots.disallowed.join(", ")}: not read by research until reviewed (EVD-04)`);
  if (m?.analysis?.pdfLinks.length) out.notes.push("nutrition or menu PDF available");
  if (m?.analysis?.embeddedData.length) out.notes.push(`embedded data: ${m.analysis.embeddedData.join(", ")}`);
  if (m && !m.onOfficial) out.notes.push(`redirected off the official domain to ${m.finalUrl}`);
  return out;
}

export function summarize(results: ChainBenchmark[]) {
  const by: Record<string, number> = {};
  for (const r of results) by[r.verdict] = (by[r.verdict] ?? 0) + 1;
  const measured = results.filter((r) => r.menu);
  const ms = measured.map((r) => r.menu?.ms ?? 0).sort((a, b) => a - b);
  return {
    chains: results.length,
    verdicts: by,
    readable: (by.readable_with_nutrition ?? 0) + (by.readable_menu_only ?? 0),
    robotsRestricted: results.filter((r) => r.robots.disallowed.length).length,
    medianMenuMs: ms.length ? ms[Math.floor(ms.length / 2)] : null,
  };
}

/** Chains of a run not yet measured, in benchmark order (resumable runs; DEC-036). */
export function pendingChains(all: readonly string[], storedSubjects: Iterable<string>, batch: number) {
  const done = new Set(storedSubjects);
  return all.filter((slug) => !done.has(`chain:${slug}`)).slice(0, Math.max(batch, 0));
}

/** A run id that sorts by time and cannot collide within a minute. */
export function newRunId(kind: "chains" | "independent" | "stores", now = new Date(), random = Math.random) {
  const stamp = now.toISOString().slice(0, 16).replace(/[-:T]/g, "");
  return `${kind}-${stamp}-${Math.floor(random() * 0x10000).toString(16).padStart(4, "0")}`;
}

/** Probe with a hard deadline so a slow site cannot stall a batch past the function limit. */
export async function probeWithDeadline(slug: string, fetcher: BenchFetcher, ms: number): Promise<ChainBenchmark> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<ChainBenchmark>((resolve) => {
    timer = setTimeout(
      () =>
        resolve({
          chain: slug,
          domains: officialDomains(slug),
          robots: { fetched: false, disallowed: [] },
          menu: null,
          nutrition: null,
          verdict: "unreachable",
          notes: [`benchmark deadline of ${Math.round(ms / 1000)} s reached`],
        }),
      ms,
    );
  });
  try {
    return await Promise.race([probeChain(slug, fetcher), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Engine benchmark record per chain (OC-8 §4): each stage reported separately; nothing counts as success by itself. */
export type EngineBenchmark = {
  chain: string;
  engine: string;
  stages: {
    reachable: boolean;
    sourceDiscovered: boolean;
    extracted: boolean;
    validated: boolean;
    nutritionPublished: boolean;
    nutritionEstimable: number;
    saved: boolean;
    locationApplicability: "all_us_statement" | "needs_store_evidence" | "not_applicable";
    customerVisible: "now_everywhere" | "after_store_confirmation" | "no";
  };
  failure: string | null;
  items: number;
  withNutrition: number;
  bestMethod: string | null;
  menuSources: string[];
  nutritionSources: string[];
  ms: number;
  attempts: { url: string; outcome: string; status: number | null; ms: number; methods: Record<string, number>; valid: number; reason?: string; sample?: string[] }[];
  candidates: { url: string; kind: string; from: string; score: number }[];
  sample: { name: string; nutrition: boolean; price: boolean; via: string; category?: string | null }[];
  diagnostics: unknown;
};

export const STAGES = ["reachable", "sourceDiscovered", "extracted", "validated", "nutritionPublished", "saved"] as const;

export function summarizeEngine(results: EngineBenchmark[]) {
  const stages: Record<string, number> = {};
  for (const s of STAGES) stages[s] = results.filter((r) => r.stages[s]).length;
  const failures: Record<string, number> = {};
  for (const r of results) if (r.failure) failures[r.failure] = (failures[r.failure] ?? 0) + 1;
  const methods: Record<string, number> = {};
  for (const r of results) if (r.bestMethod && r.stages.validated) methods[r.bestMethod] = (methods[r.bestMethod] ?? 0) + 1;
  const ms = results.map((r) => r.ms).sort((a, b) => a - b);
  return {
    chains: results.length,
    stages,
    failures,
    methods,
    items: results.reduce((n, r) => n + r.items, 0),
    withNutrition: results.reduce((n, r) => n + r.withNutrition, 0),
    customerVisibleNow: results.filter((r) => r.stages.customerVisible === "now_everywhere").length,
    medianResearchMs: ms.length ? ms[Math.floor(ms.length / 2)] : null,
  };
}

/** Size-capped JSON for storage (diagnostics must not bloat the beta database). */
export function capJson(value: unknown, maxChars = 8000): unknown {
  const text = JSON.stringify(value);
  if (!text || text.length <= maxChars) return value;
  return { truncated: true, preview: text.slice(0, maxChars) };
}
