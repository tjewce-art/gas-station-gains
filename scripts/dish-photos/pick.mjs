// Adds chosen candidates (candidates.mjs) to the dish photo library as variants (DEC-077).
// Usage: node scripts/dish-photos/pick.mjs CANDIDATE_DIR type:1,3,4 [type:2 ...]
//        target=source:1,2 files candidates gathered for one type under another (burritos found for bowls)
//        node scripts/dish-photos/pick.mjs --refresh-credits   (re-reads author and licence of every variant)
// Each chosen preview (960 px) is centre-cropped to 640x480 WebP as public/dishes/<type>-<n>.webp,
// and its source page, author and licence go to the manifest and credits page.
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { polite, fileInfo } from "../lib/commons.mjs";
import { readManifest, writeOutputs } from "./outputs.mjs";

const SHRINK = new URL("shrink.py", import.meta.url).pathname;
const [dir, ...specs] = process.argv.slice(2);
if (dir === "--refresh-credits") {
  const manifest = readManifest();
  for (const list of Object.values(manifest))
    for (const v of list) {
      const ii = await fileInfo(v.commonsTitle).catch(() => null);
      if (ii && ii.author !== "see source page") v.author = ii.author;
      if (ii && ii.licence !== "see source page") v.licence = ii.licence;
    }
  writeOutputs(manifest);
  process.exit(0);
}
const candidates = JSON.parse(readFileSync(join(dir, "candidates.json"), "utf8"));
const manifest = readManifest();
for (const spec of specs) {
  const [names, list] = spec.split(":");
  const [type, source = type] = names.split("=");
  const chosen = list.split(",").map((n) => candidates[source]?.[Number(n) - 1]).filter(Boolean);
  const variants = (manifest[type] ?? []).filter((v) => !chosen.some((c) => c.title === v.commonsTitle));
  for (const c of chosen) {
    const n = variants.length + 1;
    const res = await polite(c.preview);
    if (!res.ok) { console.log("download", type, c.title, res.status); continue; }
    const tmp = join(tmpdir(), `gsg-${type}-${n}.img`);
    writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
    const file = `${type}-${n}.webp`;
    execFileSync("python3", ["-I", SHRINK, tmp, new URL(`../../public/dishes/${file}`, import.meta.url).pathname]);
    rmSync(tmp);
    variants.push({ file: `/dishes/${file}`, commonsTitle: c.title, page: c.page, licence: c.licence, author: c.author });
    console.log("ok", type, file, c.title);
  }
  manifest[type] = variants;
  writeOutputs(manifest);
}
