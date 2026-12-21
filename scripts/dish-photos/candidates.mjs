// Candidate photos per dish type from Wikimedia Commons category pages (DEC-077). Commons search
// refuses shared cloud addresses ("Search is currently too busy"), but category pages load, and
// each lists dozens of photos, enough for 3-4 variants per dish type (owner 2026-12-21: "each dish
// needs like 3 or 4 different variations of the picture"). Candidates are downloaded as small
// previews with their licence and author; a person then picks the variants (pick.mjs), because a
// category also holds packaging, menus and restaurant shots that a filter cannot tell apart.
// Usage: node scripts/dish-photos/candidates.mjs OUTDIR [type ...]   (needs commons + upload.wikimedia.org)
import { mkdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { polite, fileInfo } from "../lib/commons.mjs";

/** Commons categories per dish type, best first. */
export const CATEGORIES = {
  "grilled-chicken-plate": ["Grilled_chicken"],
  "chicken-sandwich": ["Chicken_sandwiches"],
  "chicken-over-rice": ["Chicken_and_rice", "Halal_food"],
  "burrito-bowl": ["Burritos"],
  "rice-bowl": ["Chicken_and_rice"],
  salmon: ["Grilled_salmon"],
  steak: ["Steaks"],
  "grilled-chicken-salad": ["Chicken_salads"],
  "chicken-caesar": ["Chicken_salads"],
  wrap: ["Chicken_sandwiches"],
  sub: ["Submarine_sandwiches"],
  "pizza-slice": ["Slices_of_pizza"],
  omelette: ["Omelettes"],
  spaghetti: ["Spaghetti_and_meatballs"],
  "stir-fry": ["Beef_and_broccoli"],
  tacos: ["Tacos"],
  burrito: ["Burritos"],
  gyro: ["Gyros"],
  "rice-beans": ["Rice_and_beans"],
  "fried-chicken": ["Fried_chicken"],
  cheeseburger: ["Cheeseburgers"],
};

const SKIP = /logo|menu|sign|store|shop|restaurant|storefront|map|diagram|drawing|icon|stamp|poster|advert|packag|box|label|truck|cart|building|interior|exterior|street|people|svg|gif|tif/i;
const FREE = /^(cc0|public domain|pd|cc by(-sa)? [1-4]\.0|cc by(-sa)? 2\.5|cc by(-sa)? 2\.0|cc by(-sa)? 3\.0)/i;
const PER_TYPE = 8;

/** File titles listed on a category page, in page order. */
async function categoryFiles(category) {
  const res = await polite(`https://commons.wikimedia.org/wiki/Category:${category}`);
  if (!res.ok) return [];
  const html = await res.text();
  const titles = [...html.matchAll(/href="\/wiki\/(File:[^"]+\.(?:jpe?g|png))"/gi)].map((m) => decodeURIComponent(m[1]).replace(/_/g, " "));
  return [...new Set(titles)];
}

/** A preview (Wikimedia serves fixed widths such as 500, 960 and 1280 px) of an upload.wikimedia.org original. */
function previewUrl(original, width = 500) {
  const m = original.match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/(.+)$/);
  return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${width}px-${m[3]}` : original;
}

const [outDir, ...only] = process.argv.slice(2);
if (!outDir) throw new Error("usage: candidates.mjs OUTDIR [type ...]");
mkdirSync(outDir, { recursive: true });
const indexFile = join(outDir, "candidates.json");
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : {};
for (const [type, categories] of Object.entries(CATEGORIES)) {
  if (only.length && !only.includes(type)) continue;
  if (index[type]?.length >= PER_TYPE) continue;
  const found = [];
  for (const category of categories) {
    for (const title of await categoryFiles(category)) {
      if (found.length >= PER_TYPE) break;
      if (SKIP.test(title) || Object.values(index).flat().some((c) => c.title === title)) continue;
      const ii = await fileInfo(title).catch(() => null);
      if (!ii || ii.width < 800 || ii.height < 500 || !FREE.test(ii.licence)) continue;
      const res = await polite(previewUrl(ii.url)).catch(() => null);
      if (!res?.ok) continue;
      const file = `${type}-${found.length + 1}.jpg`;
      writeFileSync(join(outDir, file), Buffer.from(await res.arrayBuffer()));
      found.push({ file, title, url: ii.url, preview: previewUrl(ii.url, 960), page: ii.page, licence: ii.licence, author: ii.author });
      index[type] = found;
      writeFileSync(indexFile, `${JSON.stringify(index, null, 1)}\n`);
      console.log("candidate", type, title, ii.licence);
    }
  }
  index[type] = found;
  writeFileSync(indexFile, `${JSON.stringify(index, null, 1)}\n`);
  console.log("done", type, found.length);
}
