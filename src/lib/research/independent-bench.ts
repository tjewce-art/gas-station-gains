/**
 * Independent-restaurant benchmark classification (Cycle 2). Every establishment gets stage
 * flags and exactly one outcome, so website discovery, menu extraction and nutrition
 * failures are reported separately. Pure: inputs come from the admin benchmark endpoint.
 */

export type SiteProbe = {
  error?: string;
  status?: number;
  finalHost?: string;
  visibleChars?: number;
  scripts?: number;
  builder?: string | null;
  pdfs?: number;
  menuImages?: number;
  menuLinks?: number;
  ordering?: string[];
  parked?: boolean;
  corroborated?: boolean;
};

export type BenchInput = {
  website: string | null;
  probe: SiteProbe | null;
  items: number;
  usable: number;
  eligible: number;
  trace: string;
};

export type Outcome =
  | "useful_recommendations"
  | "missing_website"
  | "incorrect_or_outdated_website"
  | "access_restricted"
  | "javascript_dependent"
  | "ordering_platform"
  | "image_only_menu"
  | "pdf_extraction_failure"
  | "menu_not_found"
  | "menu_extraction_failure"
  | "insufficient_nutrition"
  | "estimation_failure"
  | "transient_network_error";

/** The research engine's own failure reason, from its trace ("engine failed 0 items none <reason>"). */
export function engineFailure(trace: string): string | null {
  return trace.match(/engine failed \d+ items \S+ ([a-z_]+)/)?.[1] ?? null;
}

/** Listed "websites" that are not the establishment's own site. */
const NOT_OWN_SITE =
  /(^|\.)(google\.[a-z.]+|facebook\.com|instagram\.com|yelp\.com|tripadvisor\.[a-z.]+|doordash\.com|grubhub\.com|ubereats\.com|seamless\.com|allmenus\.com|menupages\.com|zmenu\.com|linktr\.ee)$/i;
const DIRECTORY_PATH = /\/(business|biz|listing|directory)\//i;

export function listedSiteIsOwn(website: string): boolean {
  try {
    const url = new URL(website);
    if (NOT_OWN_SITE.test(url.hostname)) return false;
    if (DIRECTORY_PATH.test(url.pathname) || /[?&]q=/.test(url.search)) return false;
    return true;
  } catch {
    return false;
  }
}

export function classify(input: BenchInput) {
  const { website, probe, items, usable, eligible } = input;
  const trace = input.trace.toLowerCase();
  const stages = {
    validWebsite: false,
    accessible: false,
    menuDiscoverable: false,
    extracted: items > 0,
    usableNutrition: usable > 0,
    useful: eligible > 0,
  };
  const done = (outcome: Outcome) => ({ outcome, stages });
  if (!website) return done("missing_website");
  if (!listedSiteIsOwn(website)) return done("incorrect_or_outdated_website");
  // A resolver or network hiccup on GSG's side says nothing about the site: measured again.
  if (items === 0 && /EBUSY|EAI_AGAIN|ETIMEDOUT|socket hang up/i.test(probe?.error ?? ""))
    return done("transient_network_error");
  const engine = engineFailure(trace);
  const failedFetch =
    !probe ||
    Boolean(probe.error) ||
    probe.status == null ||
    probe.status === 404 ||
    probe.status === 410 ||
    probe.status >= 500;
  const restricted =
    probe?.status === 401 ||
    probe?.status === 403 ||
    probe?.status === 429 ||
    probe?.status === 451 ||
    engine === "robots_disallowed" ||
    engine === "blocked";
  if (restricted && items === 0) {
    stages.validWebsite = true;
    return done("access_restricted");
  }
  if ((failedFetch || probe?.parked || engine === "unreachable") && items === 0)
    return done("incorrect_or_outdated_website");
  stages.validWebsite = true;
  stages.accessible = true;
  const ordering = (probe?.ordering ?? []).length > 0;
  stages.menuDiscoverable =
    items > 0 ||
    (probe?.menuLinks ?? 0) > 0 ||
    (probe?.pdfs ?? 0) > 0 ||
    ordering ||
    engine === "no_items" ||
    engine === "data_not_menu";
  if (items === 0) {
    if ((probe?.pdfs ?? 0) > 0) return done("pdf_extraction_failure");
    if (engine === "javascript_only") return done("javascript_dependent");
    if (ordering && (probe?.menuLinks ?? 0) === 0) return done("ordering_platform");
    if ((probe?.visibleChars ?? 0) < 1200 && (probe?.scripts ?? 0) >= 6)
      return done("javascript_dependent");
    if (ordering) return done("ordering_platform");
    if ((probe?.menuImages ?? 0) > 0) return done("image_only_menu");
    if (engine === "no_items" || engine === "data_not_menu" || (probe?.menuLinks ?? 0) > 0)
      return done("menu_extraction_failure");
    return done("menu_not_found");
  }
  if (usable === 0) return done("estimation_failure");
  if (eligible === 0) return done("insufficient_nutrition");
  return done("useful_recommendations");
}
