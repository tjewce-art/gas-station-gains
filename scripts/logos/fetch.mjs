// Downloads brand logos from Wikimedia Commons (free or public-domain files only) into
// public/logos/, and records each file's source page, author and licence in
// public/logos/manifest.json (DEC-065). Re-runnable: brands already in the manifest are kept.
// Usage: node scripts/logos/fetch.mjs   (needs commons.wikimedia.org and upload.wikimedia.org)
// Reads Commons pages through scripts/lib/commons.mjs.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const OUT = new URL("../../public/logos/", import.meta.url);
const MANIFEST = new URL("manifest.json", OUT);

/** slug, search words, words the file title must contain. */
export const BRANDS = [
  ["mcdonalds", "McDonald's logo", /mcdonald/i], ["wendys", "Wendy's logo", /wendy/i],
  ["burger-king", "Burger King logo", /burger.?king/i], ["chickfila", "Chick-fil-A logo", /chick.?fil/i],
  ["dunkin", "Dunkin logo", /dunkin/i], ["seven", "7-Eleven logo", /7.?eleven/i],
  ["taco-bell", "Taco Bell logo", /taco.?bell/i], ["subway", "Subway restaurant logo", /subway/i],
  ["popeyes", "Popeyes logo", /popeyes/i], ["wawa", "Wawa logo", /wawa/i], ["sheetz", "Sheetz logo", /sheetz/i],
  ["chipotle", "Chipotle Mexican Grill logo", /chipotle/i], ["jersey-mikes", "Jersey Mike's logo", /jersey.?mike/i],
  ["five-guys", "Five Guys logo", /five.?guys/i], ["arbys", "Arby's logo", /arby/i], ["kfc", "KFC logo", /kfc/i],
  ["panera", "Panera Bread logo", /panera/i], ["starbucks", "Starbucks logo", /starbucks/i],
  ["dominos", "Domino's pizza logo", /domino/i], ["pizza-hut", "Pizza Hut logo", /pizza.?hut/i],
  ["papa-johns", "Papa John's logo", /papa.?john/i], ["wingstop", "Wingstop logo", /wingstop/i],
  ["sonic", "Sonic Drive-In logo", /sonic/i], ["whataburger", "Whataburger logo", /whataburger/i],
  ["raising-canes", "Raising Cane's logo", /raising.?cane/i], ["shake-shack", "Shake Shack logo", /shake.?shack/i],
  ["panda-express", "Panda Express logo", /panda.?express/i], ["in-n-out", "In-N-Out Burger logo", /in.?n.?out/i],
  ["white-castle", "White Castle logo", /white.?castle/i], ["jack-in-the-box", "Jack in the Box logo", /jack.?in.?the.?box/i],
  ["qdoba", "Qdoba logo", /qdoba/i], ["circle-k", "Circle K logo", /circle.?k/i], ["quiktrip", "QuikTrip logo", /quiktrip/i],
  ["racetrac", "RaceTrac logo", /racetrac/i], ["caseys", "Casey's General Store logo", /casey/i],
  ["sweetgreen", "Sweetgreen logo", /sweetgreen/i], ["cava", "Cava restaurant logo", /cava/i],
  ["smoothie-king", "Smoothie King logo", /smoothie.?king/i], ["tropical-smoothie", "Tropical Smoothie Cafe logo", /tropical/i],
  ["speedway", "Speedway LLC logo", /speedway/i], ["quickchek", "QuickChek logo", /quick.?chek/i],
  ["cumberland", "Cumberland Farms logo", /cumberland/i], ["friendlys", "Friendly's logo", /friendly/i],
  ["shell", "Shell logo", /shell/i], ["exxon", "Exxon logo", /exxon/i], ["mobil", "Mobil logo", /mobil/i],
  ["sunoco", "Sunoco logo", /sunoco/i], ["bp", "BP logo", /\bbp\b/i], ["citgo", "Citgo logo", /citgo/i],
  ["valero", "Valero logo", /valero/i], ["gulf", "Gulf Oil logo", /gulf/i], ["getty", "Getty Petroleum logo", /getty/i],
  ["cvs", "CVS Pharmacy logo", /cvs/i], ["walgreens", "Walgreens logo", /walgreens/i], ["rite-aid", "Rite Aid logo", /rite.?aid/i],
  // Product brands on cooler items.
  ["fairlife", "Fairlife logo", /fairlife/i], ["premier-protein", "Premier Protein logo", /premier/i],
  ["pure-protein", "Pure Protein logo", /pure.?protein/i], ["chomps", "Chomps logo", /chomps/i],
  ["starkist", "StarKist logo", /starkist/i], ["sabra", "Sabra logo", /sabra/i], ["quest", "Quest Nutrition logo", /quest/i],
  ["planters", "Planters logo", /planters/i], ["oikos", "Oikos logo", /oikos/i], ["nesquik", "Nesquik logo", /nesquik/i],
  ["muscle-milk", "Muscle Milk logo", /muscle.?milk/i], ["lunchables", "Lunchables logo", /lunchables/i],
  ["jack-links", "Jack Link's logo", /jack.?link/i], ["good-culture", "Good Culture logo", /good.?culture/i],
  ["eggland", "Eggland's Best logo", /eggland/i], ["dannon", "Dannon logo", /dannon/i], ["built", "Built Brands logo", /built/i],
  ["blue-diamond", "Blue Diamond Growers logo", /blue.?diamond/i], ["barebells", "Barebells logo", /barebells/i],
  ["babybel", "Babybel logo", /babybel/i], ["chobani", "Chobani logo", /chobani/i], ["core-power", "Core Power logo", /core.?power/i],
  ["kind", "Kind bar logo", /\bkind\b/i], ["clif", "Clif Bar logo", /clif/i], ["rxbar", "RXBAR logo", /rxbar/i],
  ["slim-jim", "Slim Jim logo", /slim.?jim/i], ["oscar-mayer", "Oscar Mayer logo", /oscar.?mayer/i],
];

import { polite, search, fileInfo } from "../lib/commons.mjs";

const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};
const only = process.argv.slice(2);
for (const [slug, query, must] of BRANDS) {
  if (only.length ? !only.includes(slug) : manifest[slug]) continue;
  try {
    const titles = (await search(query))
      .filter((t) => must.test(t) && /logo|wordmark/i.test(t) && /\.(svg|png)$/i.test(t))
      .sort((a, b) => Number(/\.svg$/i.test(b)) - Number(/\.svg$/i.test(a)) || a.length - b.length);
    if (!titles.length) { console.log("none", slug); continue; }
    const ii = await fileInfo(titles[0]);
    if (!ii) { console.log("noinfo", slug); continue; }
    if (ii.bytes > 600_000) { console.log("too large", slug, ii.bytes); continue; }
    const src = ii.url;
    const img = await polite(src);
    if (!img.ok) { console.log("download", slug, img.status); continue; }
    const ext = /\.svg$/i.test(src) ? "svg" : /\.jpe?g$/i.test(src) ? "jpg" : "png";
    const file = `${slug}.${ext}`;
    writeFileSync(new URL(file, OUT), Buffer.from(await img.arrayBuffer()));
    manifest[slug] = {
      file: `/logos/${file}`,
      commonsTitle: titles[0],
      page: ii.page,
      licence: ii.licence,
      author: ii.author,
    };
    console.log("ok", slug, titles[0], manifest[slug].licence);
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
  } catch (error) {
    console.log("error", slug, String(error).slice(0, 120));
  }
}
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
// The app's lookup table (slug → file), generated so the client bundle stays tiny.
const table = Object.fromEntries(Object.entries(manifest).map(([slug, row]) => [slug, row.file]).sort());
writeFileSync(
  new URL("../../src/lib/brand-logos.generated.ts", import.meta.url),
  `// Generated by scripts/logos/fetch.mjs from public/logos/manifest.json (DEC-065). Do not edit.\nexport const LOGO_FILES: Record<string, string> = ${JSON.stringify(table, null, 2)};\n`,
);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rows = Object.entries(manifest).sort().map(([slug, r]) => `<li><img src="${esc(r.file)}" alt="" height="20"> <b>${esc(slug)}</b>: <a href="${esc(r.page)}">${esc(r.commonsTitle)}</a>, ${esc(r.licence)}${r.author && r.author !== "see source page" ? `, by ${esc(r.author)}` : ""}.</li>`);
writeFileSync(new URL("credits.html", OUT), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Gas Station Gains: logo credits</title><style>body{font:15px/1.55 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem}</style></head><body><h1>Logo credits</h1><p>Brand logos from Wikimedia Commons. Trademarks belong to their owners; a logo identifies the brand only and does not mean the brand endorses Gas Station Gains.</p><ul>\n${rows.join("\n")}\n</ul></body></html>\n`);
