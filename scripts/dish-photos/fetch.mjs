// Dish-type photo library from Wikimedia Commons (DEC-065, owner 2026-12-16: "a library of
// pictures of food"). One representative photo per dish type, never per restaurant: the app labels
// it "Representative photo". Originals are shrunk to 640x480 WebP by shrink.py. Every file's
// source page, author and licence go to public/dishes/manifest.json and public/dishes/credits.html.
// Usage: node scripts/dish-photos/fetch.mjs [id ...]   (needs commons + upload.wikimedia.org)
// Commons search refuses shared cloud addresses; candidates.mjs + pick.mjs read category pages instead (DEC-077).
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { polite, search, fileInfo } from "../lib/commons.mjs";
import { readManifest, writeOutputs } from "./outputs.mjs";
const OUT = new URL("../../public/dishes/", import.meta.url);
const SHRINK = new URL("shrink.py", import.meta.url).pathname;
import { DISH_TYPES } from "../../src/lib/dish-photo.ts";

const SKIP = /logo|menu|sign|store|shop|restaurant|map|diagram|drawing|icon|stamp|poster|advert|packag|box|label|svg/i;
const FREE = /^(cc0|public domain|pd|cc by(-sa)? [1-4]\.0|cc by(-sa)? 2\.5|cc by(-sa)? 2\.0|cc by(-sa)? 3\.0)/i;

const manifest = readManifest();
const only = process.argv.slice(2);
const work = join(tmpdir(), "gsg-dish-photos");
mkdirSync(work, { recursive: true });
for (const { id, query, must } of DISH_TYPES) {
  if (only.length ? !only.includes(id) : manifest[id]) continue;
  try {
    const titles = (await search(`${query} filetype:bitmap`)).filter((t) => must.test(t) && !SKIP.test(t) && /\.(jpe?g|png|webp)$/i.test(t));
    let chosen = null;
    for (const title of titles.slice(0, 4)) {
      const ii = await fileInfo(title);
      if (!ii || ii.width < 640 || ii.height < 400 || ii.bytes > 15_000_000 || !FREE.test(ii.licence)) continue;
      chosen = { title, ii, licence: ii.licence };
      break;
    }
    if (!chosen) { console.log("none", id); continue; }
    const res = await polite(chosen.ii.url);
    if (!res.ok) { console.log("download", id, res.status); continue; }
    const original = join(work, `${id}.orig`);
    writeFileSync(original, Buffer.from(await res.arrayBuffer()));
    execFileSync("python3", ["-I", SHRINK, original, new URL(`${id}.webp`, OUT).pathname]);
    rmSync(original);
    manifest[id] = [{
      file: `/dishes/${id}.webp`,
      commonsTitle: chosen.title,
      page: chosen.ii.page,
      licence: chosen.licence,
      author: chosen.ii.author,
    }];
    console.log("ok", id, chosen.title, chosen.licence);
    writeOutputs(manifest);
  } catch (error) {
    console.log("error", id, String(error).slice(0, 140));
  }
}
writeOutputs(manifest);
