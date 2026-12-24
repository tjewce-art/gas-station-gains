/**
 * Brand recognition only. The hand-written chain boards that used to live here
 * were removed from every customer path in Phase 1 (INT-12, REJ-02) and are
 * preserved in archive/legacy-data/. A recognized brand never implies a menu.
 */

/** Customer note for chain menus read from a third-party national listing (CHN-08). */
export const CHAIN_SCOPE_NOTE =
  "National chain menu from a third-party listing. Not confirmed for this store.";

export type ChainKind = "restaurant" | "convenience";

/**
 * Brand recognition plus, where known, the chain's official web domains and kind.
 * Domains are used only to tie a location to its chain (identity): a location
 * whose own provider-listed website is on one of these domains is a location of
 * the chain. A wrong or missing domain can only make a location unconfirmed,
 * never confirm one. Entered by engineering from public knowledge; to be
 * re-checked on the beta (CHN-01).
 */
const BRANDS: { slug: string; test: RegExp; domains?: string[]; kind?: ChainKind }[] = [
  { slug: "bolla", test: /\bbolla\b/, domains: ["bollamarket.com"], kind: "convenience" },
  // The listed website friendlys.com sells packaged ice cream; the restaurants' menu is elsewhere.
  { slug: "friendlys", test: /\bfriendly['’]?s\b/, domains: ["friendlysrestaurants.com"], kind: "restaurant" },
  { slug: "quickchek", test: /quick\s*chek/, domains: ["quickchek.com"], kind: "convenience" },
  {
    slug: "seven",
    test: /7[\s-]*eleven|seven[\s-]*eleven/,
    domains: ["7-eleven.com"],
    kind: "convenience",
  },
  { slug: "speedway", test: /\bspeedway\b/, domains: ["speedway.com"], kind: "convenience" },
  { slug: "mcdonalds", test: /mc\s*donald/, domains: ["mcdonalds.com"], kind: "restaurant" },
  { slug: "wendys", test: /\bwendy/, domains: ["wendys.com"], kind: "restaurant" },
  {
    slug: "chickfila",
    test: /chick[\s-]*fil[\s-]*a/,
    domains: ["chick-fil-a.com"],
    kind: "restaurant",
  },
  { slug: "cumberland", test: /cumberland/, domains: ["cumberlandfarms.com"], kind: "convenience" },
  { slug: "dunkin", test: /\bdunkin/, domains: ["dunkindonuts.com"], kind: "restaurant" },
  { slug: "burger-king", test: /burger\s*king/, domains: ["bk.com"], kind: "restaurant" },
  { slug: "handy-pantry", test: /handy\s*pantry/, kind: "convenience" },
  { slug: "taco-bell", test: /taco\s*bell/, domains: ["tacobell.com"], kind: "restaurant" },
  { slug: "subway", test: /\bsubway\b/, domains: ["subway.com"], kind: "restaurant" },
  { slug: "popeyes", test: /popeyes/, domains: ["popeyes.com"], kind: "restaurant" },
  { slug: "wawa", test: /\bwawa\b/, domains: ["wawa.com"], kind: "convenience" },
  { slug: "sheetz", test: /\bsheetz\b/, domains: ["sheetz.com"], kind: "convenience" },
  { slug: "chipotle", test: /chipotle/, domains: ["chipotle.com"], kind: "restaurant" },
  { slug: "jersey-mikes", test: /jersey\s*mike/, domains: ["jerseymikes.com"], kind: "restaurant" },
  { slug: "five-guys", test: /five\s*guys/, domains: ["fiveguys.com"], kind: "restaurant" },
  { slug: "arbys", test: /\barby/, domains: ["arbys.com"], kind: "restaurant" },
  { slug: "kfc", test: /\bkfc\b|kentucky fried/, domains: ["kfc.com"], kind: "restaurant" },
  { slug: "panera", test: /\bpanera\b/, domains: ["panerabread.com"], kind: "restaurant" },
  { slug: "starbucks", test: /starbucks/, domains: ["starbucks.com"], kind: "restaurant" },
  { slug: "dominos", test: /domino/, domains: ["dominos.com"], kind: "restaurant" },
  { slug: "pizza-hut", test: /pizza\s*hut/, domains: ["pizzahut.com"], kind: "restaurant" },
  { slug: "papa-johns", test: /papa\s*john/, domains: ["papajohns.com"], kind: "restaurant" },
  { slug: "wingstop", test: /wingstop/, domains: ["wingstop.com"], kind: "restaurant" },
  { slug: "checkers", test: /\bcheckers\b|\brally['’]?s\b/, domains: ["checkersandrallys.com", "checkers.com"], kind: "restaurant" },
  { slug: "shahs-halal", test: /\bshah['’]?s\s+halal\b/, domains: ["shahshalalfood.com"], kind: "restaurant" },
  { slug: "nathans", test: /\bnathan['’]?s\b/, domains: ["nathansfamous.com"], kind: "restaurant" },
  { slug: "sonic", test: /\bsonic\b/, domains: ["sonicdrivein.com"], kind: "restaurant" },
  { slug: "whataburger", test: /whataburger/, domains: ["whataburger.com"], kind: "restaurant" },
  {
    slug: "raising-canes",
    test: /raising\s*cane|cane'?s/,
    domains: ["raisingcanes.com"],
    kind: "restaurant",
  },
  { slug: "shake-shack", test: /shake\s*shack/, domains: ["shakeshack.com"], kind: "restaurant" },
  {
    slug: "panda-express",
    test: /panda\s*express/,
    domains: ["pandaexpress.com"],
    kind: "restaurant",
  },
  { slug: "in-n-out", test: /in[\s-]*n[\s-]*out/, domains: ["in-n-out.com"], kind: "restaurant" },
  {
    slug: "white-castle",
    test: /white\s*castle/,
    domains: ["whitecastle.com"],
    kind: "restaurant",
  },
  {
    slug: "jack-in-the-box",
    test: /jack\s*in\s*the\s*box/,
    domains: ["jackinthebox.com"],
    kind: "restaurant",
  },
  { slug: "qdoba", test: /qdoba/, domains: ["qdoba.com"], kind: "restaurant" },
  { slug: "circle-k", test: /circle\s*k/, domains: ["circlek.com"], kind: "convenience" },
  {
    slug: "quiktrip",
    test: /quik\s*trip|quiktrip/,
    domains: ["quiktrip.com"],
    kind: "convenience",
  },
  {
    slug: "racetrac",
    test: /race\s*trac|racetrac/,
    domains: ["racetrac.com"],
    kind: "convenience",
  },
  { slug: "caseys", test: /casey'?s/, domains: ["caseys.com"], kind: "convenience" },
  { slug: "sweetgreen", test: /sweetgreen/, domains: ["sweetgreen.com"], kind: "restaurant" },
  { slug: "cava", test: /\bcava\b/, domains: ["cava.com"], kind: "restaurant" },
  {
    slug: "smoothie-king",
    test: /smoothie\s*king/,
    domains: ["smoothieking.com"],
    kind: "restaurant",
  },
  {
    slug: "tropical-smoothie",
    test: /tropical\s*smoothie/,
    domains: ["tropicalsmoothiecafe.com"],
    kind: "restaurant",
  },
];

export function franchiseKey(name: string, brand = ""): string | null {
  const text = `${name} ${brand}`.toLowerCase();
  for (const row of BRANDS) {
    if (row.test.test(text)) return row.slug;
  }
  return detectedChain(name, brand);
}

// ---------------------------------------------------------------------------
// Chains detected from the directory (DEC-051). The hand list above is a seed and an override;
// every other chain comes from the data: a website domain shared by three or more locations
// under one name, in any covered region. Loaded into memory by `chain-registry.ts`.

/** A location's chain key: its brand, else its name, normalized ("Jersey Mike's Subs" = "Jersey Mike's"). */
export function nameKey(name: string): string {
  return name.toLowerCase().replace(/#\s*\d+|[^a-z0-9]|(subs?|restaurants?)$/g, "");
}

const RESTAURANT_KINDS = new Set(["restaurant", "fast_food", "deli", "cafe", "bakery", "food_court"]);

type Detected = { slug: string; domain: string; kind: ChainKind; name: string };
let detectedByKey = new Map<string, Detected>();
let detectedBySlug = new Map<string, Detected>();

/** Installs the detected chains (name key -> chain). Hand-listed domains keep their own slug. */
export function setDetectedChains(
  rows: { nameKey: string; domain: string; kind: string; name: string }[],
) {
  const byKey = new Map<string, Detected>();
  const bySlug = new Map<string, Detected>();
  for (const row of rows) {
    const hand = BRANDS.find((b) =>
      b.domains?.some(
        (d) => row.domain === d || row.domain.endsWith(`.${d}`) || d.endsWith(`.${row.domain}`),
      ),
    );
    const chain: Detected = {
      slug: hand?.slug ?? row.domain,
      domain: row.domain,
      // Menu parsing style only: counter and shelf food (convenience, fuel, grocery) versus a
      // restaurant menu. Whether a location serves food is decided per establishment (DEC-052).
      kind: hand?.kind ?? (RESTAURANT_KINDS.has(row.kind) ? "restaurant" : "convenience"),
      name: row.name,
    };
    if (row.nameKey) byKey.set(row.nameKey, chain);
    if (!hand) bySlug.set(chain.slug, chain);
  }
  detectedByKey = byKey;
  detectedBySlug = bySlug;
}

/** Number of detected chains in memory (0 until the registry is loaded). */
export function detectedChainCount() {
  return detectedBySlug.size;
}

function detectedChain(name: string, brand = ""): string | null {
  if (detectedByKey.size === 0) return null;
  for (const text of [brand, name]) {
    if (!text) continue;
    const hit = detectedByKey.get(nameKey(text));
    if (hit) return hit.slug;
  }
  return null;
}

/** Words a chain location's own map name may add to the brand ("McDonald's #4411", "Dunkin' Donuts"). */
// Words chains put after their brand ("Popeyes Louisiana Kitchen", "Nathan's Famous").
const NAME_EXTRAS = new Set([
  "louisiana",
  "kitchen",
  "famous",
  "drive",
  "thru",
  "through",
  "in",
  "s",
  "store",
  "restaurant",
  "station",
  "gas",
  "express",
  "the",
  "donuts",
  "coffee",
  "company",
  "food",
  // Raising Cane's Chicken Fingers, Church's Texas Chicken: the chain's own full name.
  "chicken",
  "fingers",
  "co",
  "and",
  "no",
]);

/**
 * Strict recognition for discovery (CHN-04, TST-INT-17): the map's brand tag names
 * the chain, or the place name is the brand plus only store numbers and generic
 * words. "Wendy's Diner" is not Wendy's unless the map's brand tag says so.
 */
export function recognizedChain(name: string, brand = ""): string | null {
  if (brand) {
    const byBrand = franchiseKey(brand);
    if (byBrand) return byBrand;
  }
  // A chain counter inside another store ("Dunkin' - Stop & Shop", "Starbucks (Target)",
  // "Subway @ Exxon") is the chain: the host store's name after a separator is ignored (DEC-066).
  const lower = name
    .toLowerCase()
    .replace(/\s*(?:\(.*\)|\[.*\]|\s[-–|@]\s.*|@.*|\s(?:at|inside|in)\s+(?:the\s+)?(?:stop|target|walmart|shoprite|king kullen|kroger|home depot|exxon|shell|mobil|bp|sunoco|speedway|7-eleven|cvs|walgreens|costco|bj'?s|macy'?s|mall|airport|hospital|university|college).*)$/, "")
    .trim();
  for (const row of BRANDS) {
    if (!row.test.test(lower)) continue;
    const rest = lower
      .replace(row.test, " ")
      .replace(/[^a-z]+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean);
    return rest.every((word) => NAME_EXTRAS.has(word)) ? row.slug : null;
  }
  // Detected chains match on the exact normalized name, which is already strict.
  return detectedChain(name, brand);
}

const BY_SLUG = new Map(BRANDS.map((row) => [row.slug, row]));

export function chainKind(slug: string): ChainKind {
  return BY_SLUG.get(slug)?.kind ?? detectedBySlug.get(slug)?.kind ?? "restaurant";
}

/** Every recognised chain with an official domain (the existing brand list plus detected chains). */
export function chainsWithDomains(): string[] {
  return [...new Set([...BRANDS.map((row) => row.slug), ...detectedBySlug.keys()])].filter((slug) => officialDomains(slug).length > 0);
}

export function officialDomains(slug: string): string[] {
  const hand = BY_SLUG.get(slug)?.domains;
  if (hand) return hand;
  const detected = detectedBySlug.get(slug);
  return detected ? [detected.domain] : [];
}

/** True when the URL's host is one of the chain's official domains or a subdomain of one. */
export function onOfficialDomain(slug: string, url: string | undefined | null): boolean {
  if (!url) return false;
  let host = "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  } catch {
    return false;
  }
  return officialDomains(slug).some((domain) => host === domain || host.endsWith(`.${domain}`));
}
