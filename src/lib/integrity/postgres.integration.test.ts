/**
 * Real-Postgres integration tests (TST-DB-05…09, TST-FIN-03d, TST-SEC-04c, TST-Q-09, TST-OPS-04, TST-EVD-08).
 * Skipped unless GSG_TEST_PG_URL points at a disposable Postgres server whose
 * user may create databases, e.g. postgres://gsg@127.0.0.1:55432/postgres.
 * Never point it at a shared or production server: the test creates and drops
 * its own databases.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

const ADMIN = process.env.GSG_TEST_PG_URL;
const skip = ADMIN ? false : "GSG_TEST_PG_URL not set";
const tag = `gsg_it_${process.pid}`;
const cwd = process.cwd();

function dbUrl(name: string) {
  const url = new URL(ADMIN as string);
  url.pathname = `/${name}`;
  return url.toString();
}

function psql(sql: string, db = "postgres") {
  return execFileSync("psql", [dbUrl(db), "-v", "ON_ERROR_STOP=1", "-Atqc", sql], { encoding: "utf8" }).trim();
}

function clean(env: Record<string, string>) {
  const base: Record<string, string> = { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "" };
  return { ...base, ...env };
}

/** Runs the migrator; returns stdout and stderr together. */
function migrate(env: Record<string, string>, expectStatus = 0) {
  const run = spawnSync("node", ["scripts/migrate.mjs"], { cwd, env: clean(env), encoding: "utf8" });
  assert.equal(run.status, expectStatus, run.stderr);
  return `${run.stdout}\n${run.stderr}`;
}

function runTs(code: string, env: Record<string, string>) {
  return execFileSync("node", ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", code], { cwd, env: clean(env), encoding: "utf8" }).trim();
}

const PROD = `${tag}_prod`;
const BRANCH = `${tag}_branch`;

test("TST-DB-05 production migrates and labels its database; preview without isolation skips", { skip }, () => {
  psql(`drop database if exists ${PROD}`);
  psql(`create database ${PROD}`);
  const prodOut = migrate({ VERCEL_ENV: "production", DATABASE_URL: dbUrl(PROD) });
  assert.match(prodOut, /applied 0005_environment_label\.sql/);
  assert.equal(psql("select label from gsg_environment", PROD), "production");
  const before = psql("select count(*) from _migrations", PROD);
  const previewOut = migrate({ VERCEL_ENV: "preview", DATABASE_URL: dbUrl(PROD) });
  assert.match(previewOut, /preview build — skipping/);
  assert.equal(psql("select count(*) from _migrations", PROD), before);
});

test("TST-DB-06 preview declared isolated but pointed at production is refused and changes nothing", { skip }, () => {
  psql("create table gsg_canary (x int)", PROD);
  psql("delete from _migrations where name = '0004_durable_limits.sql'", PROD); // pretend one is pending
  // The refusal fails the build (DEC-036) so a beta pointed at production is never served.
  const out = migrate({ VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(PROD) }, 1);
  assert.match(out, /REFUSED/);
  assert.equal(psql("select count(*) from _migrations where name = '0004_durable_limits.sql'", PROD), "0", "nothing applied");
  psql("insert into _migrations (name) values ('0004_durable_limits.sql')", PROD);
});

test("TST-DB-07 a branch copied from production is recognised as a copy and may be migrated as preview", { skip }, () => {
  psql(`drop database if exists ${BRANCH}`);
  psql(`create database ${BRANCH} template ${PROD}`);
  psql("delete from _migrations where name = '0004_durable_limits.sql'", BRANCH);
  const out = migrate({ VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(BRANCH) });
  assert.match(out, /applied 0004_durable_limits\.sql/);
  assert.equal(psql("select label from gsg_environment", BRANCH), "production", "copied label kept; host fingerprint differs");
  assert.match(out, /\[migrate\] verify \{"environment":"preview","label":"production","fingerprint":"[0-9a-f]{16}","isolatedCopy":true,"applied":1,"pending":\[\]\}/);
});

test("TST-DB-08 a non-production runtime refuses the production database and falls back to in-memory PGLite", { skip }, () => {
  const code = `const db = await import(${JSON.stringify(`${cwd}/src/lib/db.ts`)}); const sql = await db.getSql(); await sql.query("select 1"); console.log(JSON.stringify({ source: db.dbSource, refusal: db.dbRefusal }));`;
  const refused = JSON.parse(runTs(code, { VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(PROD) }).split("\n").pop() as string);
  assert.deepEqual(refused, { source: "pglite", refusal: "production_database_outside_production" });
  const ignored = JSON.parse(runTs(code, { VERCEL_ENV: "preview", DATABASE_URL: dbUrl(PROD) }).split("\n").pop() as string);
  assert.deepEqual(ignored, { source: "pglite", refusal: null }, "no isolation flag: DATABASE_URL ignored");
  const prod = JSON.parse(runTs(code, { VERCEL_ENV: "production", DATABASE_URL: dbUrl(PROD) }).split("\n").pop() as string);
  assert.deepEqual(prod, { source: "neon", refusal: null }, "production uses its database");
  const copy = JSON.parse(runTs(code, { VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(BRANCH) }).split("\n").pop() as string);
  assert.deepEqual(copy, { source: "neon", refusal: null }, "a branch copy is usable");
});

test("TST-FIN-03d / TST-SEC-04c parallel connections never exceed the spend cap or a shared limit", { skip }, () => {
  psql("delete from gsg_spend_day; delete from gsg_provider_spend; delete from gsg_rate_window", PROD);
  const code = `const m = await import(${JSON.stringify(`${cwd}/src/lib/durable-limits.ts`)});
const now = Date.UTC(2032, 0, 1, 10);
const spends = await Promise.all(Array.from({ length: 25 }, () => m.reservePaidCall({ provider: "google-places", usd: 0.3, capUsd: 1, now })));
const hits = await Promise.all(Array.from({ length: 40 }, () => m.takeShared("client-x", "search", now, { search: { perMinute: 10 } })));
console.log(JSON.stringify({ ok: spends.filter((s) => s.ok).length, allowed: hits.filter(Boolean).length }));
process.exit(0);`;
  const out = JSON.parse(runTs(code, { VERCEL_ENV: "production", DATABASE_URL: dbUrl(PROD) }).split("\n").pop() as string);
  assert.deepEqual(out, { ok: 3, allowed: 10 });
  assert.ok(Number(psql("select estimated_usd from gsg_spend_day", PROD)) <= 1);
});

test("TST-Q-09 parallel claims over real connections never exceed the global slots or double-claim a job", { skip }, () => {
  psql("delete from gsg_research_queue; update gsg_worker_slot set lease_owner = null, lease_until = 'epoch'", PROD);
  const code = `const q = await import(${JSON.stringify(`${cwd}/src/lib/research-queue.ts`)});
const place = (id) => ({ id, name: id, miles: 1, lane: "lunch", detail: "", lat: 40, lng: -73, kinds: [], foodService: "kitchen", mapsUrl: "" });
await Promise.all(Array.from({ length: 20 }, (_, i) => q.enqueue("job-" + i, place("job-" + i), "prefetch")));
await Promise.all(Array.from({ length: 50 }, () => q.enqueue("job-0", place("job-0"), "open")));
const claims = await Promise.all(Array.from({ length: 30 }, (_, i) => q.claim("w" + i)));
const keys = claims.filter(Boolean).map((j) => j.key);
console.log(JSON.stringify({ claimed: keys.length, distinct: new Set(keys).size, top: keys.includes("job-0") }));
process.exit(0);`;
  const out = JSON.parse(runTs(code, { VERCEL_ENV: "production", DATABASE_URL: dbUrl(PROD), GSG_RESEARCH_SLOTS: "5" }).split("\n").pop() as string);
  assert.deepEqual(out, { claimed: 5, distinct: 5, top: true });
  assert.equal(psql("select count(*) from gsg_research_queue", PROD), "20", "50 extra requests for one place added no rows");
  assert.equal(psql("select demand from gsg_research_queue where key = 'job-0'", PROD), "51");
});

test("TST-OPS-04 /api/health tells production, a copy of production and a refused production database apart", { skip }, () => {
  const code = `const h = await import(${JSON.stringify(`${cwd}/src/lib/ops/health.server.ts`)});
const res = await h.healthResponse();
const body = await res.json();
console.log(JSON.stringify({ status: res.status, environment: body.environment, source: body.database.source, label: body.database.label ?? null, refusal: body.database.refusal, secret: JSON.stringify(body).includes("postgres://") }));
process.exit(0);`;
  const read = (env: Record<string, string>) => JSON.parse(runTs(code, env).split("\n").pop() as string);
  assert.deepEqual(read({ VERCEL_ENV: "production", DATABASE_URL: dbUrl(PROD) }), { status: 200, environment: "production", source: "neon", label: "production", refusal: null, secret: false });
  assert.deepEqual(read({ VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(BRANCH) }), { status: 200, environment: "preview", source: "neon", label: "copy-of-production", refusal: null, secret: false });
  assert.deepEqual(read({ VERCEL_ENV: "preview", GSG_DB_ISOLATED: "1", DATABASE_URL: dbUrl(PROD) }), { status: 200, environment: "preview", source: "pglite", label: null, refusal: "production_database_outside_production", secret: false });
});

test("TST-EVD-08 migration 0009 applies over legacy-labelled rows, keeps them, and refuses new ones", { skip }, () => {
  psql("alter table gsg_menu drop constraint if exists gsg_menu_evidence_known", PROD);
  psql("insert into gsg_place (id, name) values ('legacy-evd', 'legacy') on conflict do nothing; insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ('legacy-evd', 'VERIFIED', '', '[]', now()) on conflict (place_id) do nothing", PROD);
  execFileSync("psql", [dbUrl(PROD), "-v", "ON_ERROR_STOP=1", "-q", "-f", "migrations/0009_evidence_items.sql"], { cwd, encoding: "utf8" });
  execFileSync("psql", [dbUrl(PROD), "-v", "ON_ERROR_STOP=1", "-q", "-f", "migrations/0009_evidence_items.sql"], { cwd, encoding: "utf8" });
  assert.equal(psql("select convalidated from pg_constraint where conname = 'gsg_menu_evidence_known'", PROD), "f", "NOT VALID: existing rows are not checked");
  assert.equal(psql("select evidence from gsg_menu where place_id = 'legacy-evd'", PROD), "VERIFIED", "legacy row kept for forensics");
  assert.throws(() => psql("update gsg_menu set note = 'x' where place_id = 'legacy-evd'", PROD), /gsg_menu_evidence_known/, "a legacy row cannot be rewritten under its old label");
  assert.throws(() => psql("insert into gsg_place (id, name) values ('legacy-2', 'l') on conflict do nothing; insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ('legacy-2', 'GSG_VERIFIED', '', '[]', now())", PROD), /gsg_menu_evidence_known/);
  assert.throws(
    () => psql("insert into gsg_menu_item (menu_key, version, item_id, title, evidence, identity, source_url, retrieved_at, expires_at, order_json) values ('legacy-evd', 1, 'x', 'X', 'OFFICIAL_ESTABLISHMENT', 'chain-listing', 'https://x.example', now(), now() + interval '1 day', '{}')", PROD),
    /gsg_item_listing_never_official|gsg_item_official_tied/,
  );
  // The owner-run restore still works after 0009 and leaves the check in place.
  psql("delete from gsg_menu where place_id = 'legacy-evd'; insert into gsg_menu_quarantine (place_id, evidence, note, orders_json, reason) values ('legacy-evd', 'VERIFIED', 'q', '[]', 'pre_phase1_evidence_label')", PROD);
  execFileSync("psql", [dbUrl(PROD), "-v", "ON_ERROR_STOP=1", "-q", "-f", "scripts/sql/restore-0003-quarantined-menus.sql"], { cwd, encoding: "utf8" });
  assert.equal(psql("select evidence from gsg_menu where place_id = 'legacy-evd'", PROD), "VERIFIED", "restored");
  assert.equal(psql("select convalidated from pg_constraint where conname = 'gsg_menu_evidence_known'", PROD), "f", "check restored, NOT VALID");
  psql("delete from gsg_menu where place_id = 'legacy-evd'; delete from gsg_menu_quarantine where place_id = 'legacy-evd'", PROD);
});

test("TST-DB-09 the deleting draft of 0003 (056e912) is fully reversible with the restore script", { skip }, () => {
  const REPRO = `${tag}_repro`;
  psql(`drop database if exists ${REPRO}`);
  psql(`create database ${REPRO}`);
  const draft = execFileSync("git", ["show", "056e912:migrations/0003_phase1_quarantine.sql"], { cwd, encoding: "utf8" });
  const schema = execFileSync("git", ["show", "536dbfd:migrations/0002_food_intel.sql"], { cwd, encoding: "utf8" });
  psql(schema, REPRO);
  psql(`insert into gsg_place (id, name) select 'p' || g, 'Place ' || g from generate_series(1, 5) g;
    insert into gsg_menu (place_id, evidence, note, source_url, orders_json, expires_at, version) values
      ('p1', 'VERIFIED_OFFICIAL_MENU', 'n1', 'https://a.example', '[{"t":1}]', now() + interval '1 day', 3),
      ('p2', 'UNCONFIRMED_USUAL_ORDER', 'n2', null, '[{"t":2}]', now() + interval '1 day', 1),
      ('p3', 'SOURCED_SECONDARY_MENU', 'n3', 'https://c.example', '[{"t":3}]', now() + interval '2 day', 2),
      ('p4', 'INSUFFICIENT', 'n4', null, '[]', now() + interval '6 hour', 1),
      ('p5', 'UNCONFIRMED_USUAL_ORDER', 'n5', null, '[{"t":5}]', now() + interval '1 day', 4);
    create table before_snapshot as select * from gsg_menu;`, REPRO);
  psql(draft, REPRO);
  assert.equal(psql("select count(*) from gsg_menu", REPRO), "1", "draft deleted the four legacy-labelled rows");
  assert.equal(psql("select count(*) from gsg_menu_quarantine", REPRO), "4", "and copied them first");
  execFileSync("psql", [dbUrl(REPRO), "-v", "ON_ERROR_STOP=1", "-q", "-f", "scripts/sql/restore-0003-quarantined-menus.sql"], { cwd });
  assert.equal(psql("select count(*) from (select * from before_snapshot except select * from gsg_menu) d", REPRO), "0", "every column restored");
  assert.equal(psql("select count(*) from gsg_menu", REPRO), "5");
  psql(`drop database ${REPRO}`);
});

test("cleanup", { skip }, () => {
  psql(`drop database if exists ${BRANCH}`);
  psql(`drop database if exists ${PROD}`);
});
