/**
 * Import (or refresh) one region of the place directory from overture_extract.py output (DEC-047).
 *
 *   node --experimental-strip-types scripts/directory/import-overture.ts <extract.json> <REGION> <release> --neon-branch beta
 *
 * Writes only to the named Neon branch of NEON_PROJECT_ID (default: the GSG beta project), through
 * Neon's HTTPS SQL endpoint, and refuses a database whose gsg_environment label is production.
 * The Neon API key comes from the environment (NEON_API_KEY, or a proxy that injects it).
 * Prints storage before and after, so every run is measured.
 */
import { readFileSync } from "node:fs";
import {
  finishDirectoryRelease,
  kindsForCategory,
  upsertDirectoryBatch,
  type DirectoryInput,
} from "../../src/lib/directory.ts";
import type { Sql } from "../../src/lib/db.ts";

type Extracted = {
  id: string;
  name: string | null;
  h: string[];
  conf: number | null;
  web: string | null;
  phone: string | null;
  addr: string | null;
  locality: string | null;
  postcode: string | null;
  brand: string | null;
  brand_wd: string | null;
  lat: number;
  lng: number;
  status: string | null;
};

const [file, region, release] = process.argv.slice(2);
const branchName = process.argv[process.argv.indexOf("--neon-branch") + 1];
if (!file || !region || !release || !process.argv.includes("--neon-branch") || !branchName) {
  console.error(
    "usage: import-overture.ts <extract.json> <REGION> <release> --neon-branch <branch>",
  );
  process.exit(2);
}
if (branchName === "main" || branchName === "production") {
  console.error("refused: the directory pilot imports into an isolated branch only");
  process.exit(2);
}

const PROJECT = process.env.NEON_PROJECT_ID ?? "delicate-sun-16766787";
const KEY = process.env.NEON_API_KEY ?? "proxy-injected";
const api = async (path: string) => {
  const response = await fetch(`https://console.neon.tech/api/v2${path}`, {
    headers: { authorization: `Bearer ${KEY}` },
  });
  if (!response.ok) throw new Error(`Neon API ${response.status} for ${path}`);
  return response.json();
};

const { branches } = await api(`/projects/${PROJECT}/branches`);
const branch = branches.find((b: { name: string }) => b.name === branchName);
if (!branch) throw new Error(`no branch ${branchName}`);
const { databases } = await api(`/projects/${PROJECT}/branches/${branch.id}/databases`);
const db = databases[0];
const { uri } = await api(
  `/projects/${PROJECT}/connection_uri?branch_id=${branch.id}&database_name=${db.name}&role_name=${db.owner_name}&pooled=false`,
);
const host = new URL(uri).hostname;

const sql = {
  async query<T>(text: string, params: unknown[] = []): Promise<T[]> {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`https://${host}/sql`, {
        method: "POST",
        headers: { "Neon-Connection-String": uri, "content-type": "application/json" },
        body: JSON.stringify({ query: text, params }),
      });
      const out = await response.json();
      if (response.ok) return out.rows as T[];
      if (attempt >= 3) throw new Error(`query failed ${response.status}: ${out.message}`);
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  },
} as unknown as Sql;

const env = await sql
  .query<{ label: string }>("select label from gsg_environment limit 1")
  .catch(() => []);
if (env[0]?.label === "production") {
  console.error("refused: this database is labelled production");
  process.exit(2);
}

async function storage(label: string) {
  const [row] = await sql.query<Record<string, string>>(
    `select pg_database_size(current_database())::bigint as database,
            coalesce(pg_total_relation_size(to_regclass('gsg_directory')), 0)::bigint as directory_total,
            coalesce(pg_relation_size(to_regclass('gsg_directory')), 0)::bigint as directory_heap,
            coalesce(pg_indexes_size(to_regclass('gsg_directory')), 0)::bigint as directory_indexes`,
  );
  const branchInfo = (await api(`/projects/${PROJECT}/branches/${branch.id}`)).branch;
  console.log(
    JSON.stringify({ label, ...row, neon_logical_size: branchInfo.logical_size ?? null }),
  );
}

await storage("before");
const extracted = JSON.parse(readFileSync(file, "utf8")) as Extracted[];
const rows: DirectoryInput[] = [];
const skipped: Record<string, number> = {};
for (const r of extracted) {
  const kinds = kindsForCategory(r.h);
  const name = (r.name ?? "").trim();
  if (!kinds || !name || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) {
    const why = !kinds ? `category ${r.h[1] ?? ""}/${r.h[2] ?? ""}` : "no name or point";
    skipped[why] = (skipped[why] ?? 0) + 1;
    continue;
  }
  rows.push({
    id: `ov-${r.id}`,
    name: name.slice(0, 200),
    lat: r.lat,
    lng: r.lng,
    category: r.h[r.h.length - 1] ?? null,
    kinds: kinds.join(","),
    address: r.addr,
    locality: r.locality,
    postcode: r.postcode,
    phone: r.phone,
    website: r.web,
    brand: r.brand,
    brand_wikidata: r.brand_wd,
    confidence: r.conf,
    open: r.status !== "permanently_closed",
  });
}
const started = Date.now();
const BATCH = 1000;
// --finish-only: the batches are already loaded (an interrupted run); only close the release.
for (let i = process.argv.includes("--finish-only") ? rows.length : 0; i < rows.length; i += BATCH) {
  await upsertDirectoryBatch(sql, rows.slice(i, i + BATCH), region, release);
  if ((i / BATCH) % 20 === 0) console.log(`  ${Math.min(i + BATCH, rows.length)}/${rows.length}`);
}
await finishDirectoryRelease(sql, region, release);
await sql.query("analyze gsg_directory");
const [counts] = await sql.query<Record<string, string>>(
  `select count(*) filter (where listed and open)::int as shown, count(*) filter (where not open)::int as closed,
          count(*) filter (where not listed)::int as unlisted, count(*) filter (where cardinality(legacy_ids) > 0)::int as linked
     from gsg_directory where region = $1`,
  [region],
);
console.log(
  JSON.stringify({
    extracted: extracted.length,
    candidates: rows.length,
    open_candidates: rows.filter((r) => r.open).length,
    ...counts,
    seconds: Math.round((Date.now() - started) / 1000),
    skipped_top: Object.entries(skipped)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12),
  }),
);
await storage("after");
