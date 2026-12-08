/**
 * Brand recognition only. The hand-written chain boards that used to live here
 * were removed from every customer path in Phase 1 (INT-12, REJ-02) and are
 * preserved in archive/legacy-data/. A recognized brand never implies a menu.
 */

/** Customer note for chain menus read from a third-party national listing (CHN-08). */
export const CHAIN_SCOPE_NOTE = "National chain menu from a third-party listing. Not confirmed for this store.";

const BRANDS: { slug: string; test: RegExp }[] = [
  { slug: "bolla", test: /\bbolla\b/ },
  { slug: "quickchek", test: /quick\s*chek/ },
  { slug: "seven", test: /7[\s-]*eleven|seven[\s-]*eleven/ },
  { slug: "speedway", test: /\bspeedway\b/ },
  { slug: "mcdonalds", test: /mc\s*donald/ },
  { slug: "wendys", test: /\bwendy/ },
  { slug: "chickfila", test: /chick[\s-]*fil[\s-]*a/ },
  { slug: "cumberland", test: /cumberland/ },
  { slug: "dunkin", test: /\bdunkin/ },
  { slug: "burger-king", test: /burger\s*king/ },
  { slug: "handy-pantry", test: /handy\s*pantry/ },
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

export function franchiseKey(name: string, brand = ""): string | null {
  const text = `${name} ${brand}`.toLowerCase();
  for (const row of BRANDS) {
    if (row.test.test(text)) return row.slug;
  }
  return null;
}
