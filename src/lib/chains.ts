import { STOPS, type Order } from "../data/stops.ts";

/** One menu for the whole chain. Not fetched again at every address. */
export const CHAIN_NOTE = "Same menu at every location of this chain. It is not looked up again.";

const BRANDS: { slug: string; stopId?: string; test: RegExp }[] = [
  { slug: "bolla", stopId: "bolla", test: /\bbolla\b/ },
  { slug: "quickchek", stopId: "quickchek", test: /quick\s*chek/ },
  { slug: "seven", stopId: "seven", test: /7[\s-]*eleven|seven[\s-]*eleven/ },
  { slug: "speedway", stopId: "speedway", test: /\bspeedway\b/ },
  { slug: "mcdonalds", stopId: "mcdonalds", test: /mc\s*donald/ },
  { slug: "wendys", stopId: "wendys", test: /\bwendy/ },
  { slug: "chickfila", stopId: "chickfila", test: /chick[\s-]*fil[\s-]*a/ },
  { slug: "cumberland", stopId: "mv-cf", test: /cumberland/ },
  { slug: "dunkin", stopId: "mv-dunkin", test: /\bdunkin/ },
  { slug: "burger-king", stopId: "mv-bk", test: /burger\s*king/ },
  { slug: "handy-pantry", stopId: "mv-handy", test: /handy\s*pantry/ },
  { slug: "taco-bell", test: /taco\s*bell/ },
  { slug: "subway", test: /\bsubway\b/ },
  { slug: "popeyes", test: /popeyes/ },
  { slug: "wawa", test: /\bwawa\b/ },
  { slug: "sheetz", test: /\bsheetz\b/ },
  { slug: "chipotle", test: /chipotle/ },
  { slug: "jersey-mikes", test: /jersey\s*mike/ },
  { slug: "five-guys", test: /five\s*guys/ },
  { slug: "arbys", test: /\barby/ },
  { slug: "kfc", test: /\bkfc\b|kentucky fried/ },
  { slug: "panera", test: /\bpanera\b/ },
  { slug: "starbucks", test: /starbucks/ },
  { slug: "dominos", test: /domino/ },
  { slug: "pizza-hut", test: /pizza\s*hut/ },
  { slug: "papa-johns", test: /papa\s*john/ },
  { slug: "wingstop", test: /wingstop/ },
  { slug: "sonic", test: /\bsonic\b/ },
  { slug: "whataburger", test: /whataburger/ },
  { slug: "raising-canes", test: /raising\s*cane|cane'?s/ },
  { slug: "shake-shack", test: /shake\s*shack/ },
  { slug: "panda-express", test: /panda\s*express/ },
  { slug: "in-n-out", test: /in[\s-]*n[\s-]*out/ },
  { slug: "white-castle", test: /white\s*castle/ },
  { slug: "jack-in-the-box", test: /jack\s*in\s*the\s*box/ },
  { slug: "qdoba", test: /qdoba/ },
  { slug: "circle-k", test: /circle\s*k/ },
  { slug: "quiktrip", test: /quik\s*trip|quiktrip/ },
  { slug: "racetrac", test: /race\s*trac|racetrac/ },
  { slug: "caseys", test: /casey'?s/ },
];

const STOP_SLUGS = new Map(BRANDS.filter((brand) => brand.stopId).map((brand) => [brand.slug, brand.stopId as string]));
for (const brand of BRANDS) {
  if (brand.stopId) STOP_SLUGS.set(brand.stopId, brand.stopId);
}

export function franchiseKey(name: string, brand = ""): string | null {
  const text = `${name} ${brand}`.toLowerCase();
  for (const row of BRANDS) {
    if (row.test.test(text)) return row.slug;
  }
  return null;
}

/** Saved orders for a chain we already know. Null means this brand is not on the fixed board. */
export function localChainOrders(slug: string | null | undefined): Order[] | null {
  if (!slug) return null;
  const stopId = STOP_SLUGS.get(slug);
  if (!stopId) return null;
  const stop = STOPS.find((item) => item.id === stopId);
  return stop && stop.orders.length > 0 ? stop.orders : null;
}
