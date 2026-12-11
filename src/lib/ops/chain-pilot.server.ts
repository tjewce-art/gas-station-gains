/**
 * The representative chain research pilot (DEC-052). For each pilot chain, two steps run from the
 * /admin page, one per request:
 *   before: what customers get today at a sample of the chain's New York locations, and what the
 *           previous reader (no document harvesting) finds on the official site, saving nothing;
 *   after:  the official site read with the current reader (saved as usual), then the same
 *           locations evaluated again.
 * Each step records pages fetched, bytes and time, so cost is measured with the benefit.
 */
import { franchiseKey, officialDomains } from "../chains";
import { chainLocationRows, reloadChainRegistry } from "../chain-registry";

/** Chosen from beta search frequency, New York location counts and every food class. */
export const PILOT_CHAINS = [
  "7-Eleven", "Subway", "Starbucks", "McDonald's", "Dunkin'", "Burger King", "Wendy's", "Taco Bell",
  "Stewart's Shops", "Bolla Market", "Speedway", "Chipotle", "Wingstop", "Five Guys", "KFC", "Panera Bread",
  "Jersey Mike's", "Tropical Smoothie Cafe", "Papa Johns", "Popeyes", "Pizza Hut", "Cumberland Farms", "Arby's",
  "White Castle", "QuickChek", "Krispy Krunchy Chicken", "Mirabito", "Applebee's", "Moe's Southwest Grill", "IHOP",
  "Chick-fil-A", "Shake Shack", "Just Salad", "Tim Hortons", "Domino's", "Hess Express", "Wegmans", "Stop & Shop",
  "Fastrac", "Byrne Dairy", "Sunoco", "Sweetgreen",
];

const SAMPLE = 60;

type Measure = { fetches: number; bytes: number };

function countingFetcher(measure: Measure) {
  return async (url: string) => {
    const { defaultFetcher } = await import("../chain-research");
    const page = await defaultFetcher(url);
    measure.fetches += 1;
    measure.bytes += page?.text.length ?? 0;
    return page;
  };
}

/** What customers are shown at a sample of the chain's locations (the same read the app uses). */
async function evaluateLocations(domain: string) {
  const { directoryPlace } = await import("../discovery");
  const { peekMenu } = await import("../food-store");
  const { placeRank } = await import("../rank");
  const { total, rows } = await chainLocationRows(domain, SAMPLE);
  let withMenu = 0;
  let usable1 = 0;
  let usable5 = 0;
  let publishedMeals = 0;
  let meals = 0;
  for (let i = 0; i < rows.length; i += 8) {
    await Promise.all(
      rows.slice(i, i + 8).map(async (row) => {
        const place = { ...directoryPlace(row), miles: 0, mapsUrl: "" };
        const answer = await peekMenu(place).catch(() => null);
        const orders = answer?.orders ?? [];
        if (orders.length) withMenu += 1;
        const lane = place.lane === "quick" ? "quick" : "lunch";
        const rank = placeRank(orders, lane);
        if (rank.qualifying >= 1) usable1 += 1;
        if (rank.qualifying >= 5) usable5 += 1;
        meals += rank.qualifying;
        publishedMeals += orders.filter((o) => o.nutritionStatus === "published").length;
      }),
    );
  }
  return { total, sampled: rows.length, withMenu, usable1, usable5, meals, publishedMeals };
}

function researchSummary(research: import("../research/engine/pipeline").SiteResearch | undefined) {
  if (!research) return null;
  return {
    failure: research.failure,
    reachable: research.stages.reachable,
    items: research.items.length,
    withNutrition: research.items.filter((i) => i.nutrition).length,
    documentsFound: (research.diagnostics as { documentsFound?: number }).documentsFound ?? 0,
    ms: research.ms,
  };
}

/** One pilot step for one chain. */
export async function pilotStep(name: string, phase: "before" | "after") {
  await reloadChainRegistry();
  const slug = franchiseKey(name);
  const domain = slug ? officialDomains(slug)[0] : undefined;
  if (!slug || !domain) return { name, slug, status: "not_registered" as const };
  const measure: Measure = { fetches: 0, bytes: 0 };
  let started = Date.now();
  if (phase === "before") {
    const locations = await evaluateLocations(domain);
    started = Date.now(); // research time only, as in the after step
    const { researchSite } = await import("../research/engine/pipeline");
    const { loadIntel, scopeFor } = await import("../research/engine/intel-store");
    const fetcher = countingFetcher(measure);
    const research = await researchSite(`https://www.${domain}/`, {
      fetcher: async (url) => {
        const t = Date.now();
        const page = await fetcher(url);
        return page ? { ...page, ms: Date.now() - t } : null;
      },
      intel: await loadIntel(scopeFor({ chainSlug: slug })).catch(() => []),
      documents: false,
    });
    return { name, slug, domain, status: "ok" as const, locations, research: researchSummary(research), ...measure, ms: Date.now() - started };
  }
  const { researchChainOfficial } = await import("../chain-research");
  const result = await researchChainOfficial(slug, { fetcher: countingFetcher(measure), documents: true });
  const researchMs = Date.now() - started;
  const locations = await evaluateLocations(domain);
  return {
    name,
    slug,
    domain,
    status: "ok" as const,
    saved: result.status === "saved" ? result.items : 0,
    research: researchSummary("research" in result ? result.research : undefined),
    locations,
    ...measure,
    ms: researchMs,
  };
}

type Row = { subject: string; result: Record<string, any> };

/** Totals before and after across the pilot, location counts scaled from each chain's sample. */
export function summarizePilot(rows: Row[]) {
  const side = (phase: "before" | "after") => {
    const s = { chains: 0, menus: 0, nutrition: 0, locations: 0, usable1: 0, usable5: 0, fetches: 0, mb: 0, seconds: 0 };
    for (const r of rows.filter((x) => x.subject.endsWith(`:${phase}`) && x.result.status === "ok")) {
      const res = r.result;
      s.chains += 1;
      if ((res.research?.items ?? 0) >= 3) s.menus += 1;
      if ((res.research?.withNutrition ?? 0) >= 3) s.nutrition += 1;
      const l = res.locations;
      if (l?.sampled) {
        const scale = l.total / l.sampled;
        s.locations += l.total;
        s.usable1 += Math.round(l.usable1 * scale);
        s.usable5 += Math.round(l.usable5 * scale);
      }
      s.fetches += res.fetches ?? 0;
      s.mb += (res.bytes ?? 0) / 1e6;
      s.seconds += (res.ms ?? 0) / 1000;
    }
    s.mb = Math.round(s.mb * 10) / 10;
    s.seconds = Math.round(s.seconds);
    return s;
  };
  return { before: side("before"), after: side("after") };
}
