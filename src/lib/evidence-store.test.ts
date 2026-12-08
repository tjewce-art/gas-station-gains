/**
 * Database-level evidence enforcement (TST-EVD-01…07, TST-EVD-09; EVD-03, DEC-028).
 * PGLite fallback, same SQL as Neon. TST-EVD-08 (migration over legacy rows)
 * runs on real Postgres in integrity/postgres.integration.test.ts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { itemsWithBackfill, servableItems, storeItems } from "./evidence-store.ts";
import { applicabilityOf, type Order } from "./order.ts";

const NOW = new Date().toISOString();

function meal(id: string, extra: Partial<Order> = {}): Order {
  return {
    id,
    intent: "hungry",
    title: `Meal ${id}`,
    minutes: "",
    lines: [{ name: `Meal ${id}`, cal: 500, p: 40, c: 30, f: 15, basis: "menu" }],
    price: 9.5,
    note: "",
    evidence: "OFFICIAL_ESTABLISHMENT",
    identity: "official-domain",
    sourceUrl: "https://joes-diner.example/menu",
    retrievedAt: NOW,
    ...extra,
  };
}

async function menu(key: string) {
  const sql = await getSql();
  await sql.query("delete from gsg_menu_item where menu_key = $1", [key]);
  await sql.query("insert into gsg_place (id, name) values ($1, $1) on conflict (id) do nothing", [key]);
  await sql.query(
    `insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ($1, 'OFFICIAL_ESTABLISHMENT', '', '[]', now() + interval '1 day')
     on conflict (place_id) do nothing`,
    [key],
  );
}

test("TST-EVD-01 a complete evidence record is stored and served with the database's own values", async () => {
  await menu("evd-1");
  const res = await storeItems("evd-1", 1, [meal("a"), meal("b", { evidence: "SECONDARY_SOURCED", identity: "linked-from-official", sourceUrl: "https://orders.example.com/joes" })]);
  assert.deepEqual(res, { stored: 2, rejected: [] });
  const served = await servableItems("evd-1");
  assert.deepEqual(served.map((o) => o.id), ["a", "b"], "ranked order kept");
  assert.equal(served[0].sourceUrl, "https://joes-diner.example/menu");
  const sql = await getSql();
  const rows = await sql.query<{ source_host: string; applicability: string }>("select source_host, applicability from gsg_menu_item where menu_key = 'evd-1' order by position");
  assert.deepEqual(rows.map((r) => r.source_host), ["joes-diner.example", "orders.example.com"]);
  assert.deepEqual(rows.map((r) => r.applicability), ["establishment", "establishment"]);
});

test("TST-EVD-02 the database refuses a servable meal without source URL, identity or retrieval time", async () => {
  await menu("evd-2");
  const bad = [
    meal("no-url", { sourceUrl: undefined }),
    meal("not-http", { sourceUrl: "javascript:alert(1)" }),
    meal("relative", { sourceUrl: "/menu" }),
    meal("no-identity", { identity: undefined }),
    meal("no-time", { retrievedAt: undefined }),
    meal("bad-time", { retrievedAt: "yesterday-ish" }),
    meal("blank-title", { title: "   " }),
    meal("insufficient", { evidence: "INSUFFICIENT" }),
    meal("legacy-label", { evidence: "VERIFIED" as Order["evidence"] }),
    meal("unknown-identity", { identity: "trust-me" as Order["identity"] }),
  ];
  const res = await storeItems("evd-2", 1, [...bad, meal("good")]);
  assert.equal(res.stored, 1);
  assert.equal(res.rejected.length, bad.length);
  assert.deepEqual((await servableItems("evd-2")).map((o) => o.id), ["good"], "only the complete record is served");
});

test("TST-EVD-03 a chain listing is never official; official menus must be tied; chain menus need scope", async () => {
  await menu("evd-3");
  const res = await storeItems("evd-3", 1, [
    meal("listing-official", { identity: "chain-listing", evidence: "OFFICIAL_ESTABLISHMENT" }),
    meal("listing-chain-official", { identity: "chain-listing", evidence: "OFFICIAL_CHAIN_APPLICABLE", scope: "All US locations" }),
    meal("name-only-official", { identity: "name-and-locality", evidence: "OFFICIAL_ESTABLISHMENT" }),
    meal("chain-no-scope", { identity: "official-domain", evidence: "OFFICIAL_CHAIN_APPLICABLE" }),
    meal("chain-blank-scope", { identity: "official-domain", evidence: "OFFICIAL_CHAIN_APPLICABLE", scope: "  " }),
    meal("listing-ok", { identity: "chain-listing", evidence: "SECONDARY_SOURCED", scope: "National chain menu (third-party listing)." }),
    meal("chain-ok", { identity: "official-domain", evidence: "OFFICIAL_CHAIN_APPLICABLE", scope: "All US locations" }),
  ]);
  assert.deepEqual(
    res.rejected.map((r) => r.rule).sort(),
    ["gsg_item_chain_scope", "gsg_item_chain_scope", "gsg_item_listing_never_official", "gsg_item_listing_never_official", "gsg_item_official_tied"].sort(),
  );
  const served = await servableItems("evd-3");
  assert.deepEqual(served.map((o) => o.id), ["listing-ok", "chain-ok"]);
});

test("TST-EVD-04 applicability is computed by the database and agrees with the app's rule", async () => {
  await menu("evd-4");
  const cases = [
    meal("est", {}),
    meal("listing", { identity: "chain-listing", evidence: "SECONDARY_SOURCED", scope: "x" }),
    meal("chain", { identity: "linked-from-official", evidence: "OFFICIAL_CHAIN_APPLICABLE", scope: "All US locations" }),
    meal("indep", { identity: "name-and-locality", evidence: "INDEPENDENT_EVIDENCE" }),
  ];
  await storeItems("evd-4", 1, cases);
  const sql = await getSql();
  const rows = await sql.query<{ item_id: string; applicability: string }>("select item_id, applicability from gsg_menu_item where menu_key = 'evd-4' order by position");
  assert.deepEqual(rows.map((r) => r.applicability), cases.map((c) => applicabilityOf(c)));
  await assert.rejects(
    sql.query(
      `insert into gsg_menu_item (menu_key, version, item_id, title, evidence, identity, source_url, retrieved_at, expires_at, order_json, applicability)
       values ('evd-4', 1, 'forged', 'Forged', 'SECONDARY_SOURCED', 'chain-listing', 'https://x.example', now(), now() + interval '1 day', '{}', 'chain_verified')`,
    ),
    "a writer cannot set applicability",
  );
});

test("TST-EVD-05 served values come from the checked columns, not from the stored JSON", async () => {
  await menu("evd-5");
  await storeItems("evd-5", 1, [meal("a")]);
  const sql = await getSql();
  await sql.query(
    `update gsg_menu_item set order_json = $1 where menu_key = 'evd-5'`,
    [JSON.stringify({ ...meal("a"), evidence: "OFFICIAL_CHAIN_APPLICABLE", identity: "official-domain", sourceUrl: "https://evil.example", scope: "forged" })],
  );
  const [served] = await servableItems("evd-5");
  assert.equal(served.evidence, "OFFICIAL_ESTABLISHMENT");
  assert.equal(served.sourceUrl, "https://joes-diner.example/menu");
  assert.equal(served.scope, undefined);
  await assert.rejects(sql.query("update gsg_menu_item set source_url = 'ftp://x' where menu_key = 'evd-5'"), "updates are checked too");
});

test("TST-EVD-06 a new version replaces the old; expired items are not served unless stale reads are allowed", async () => {
  await menu("evd-6");
  await storeItems("evd-6", 1, [meal("old-1"), meal("old-2")]);
  await storeItems("evd-6", 2, [meal("new-1")]);
  assert.deepEqual((await servableItems("evd-6")).map((o) => o.id), ["new-1"]);
  const longAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  await storeItems("evd-6", 3, [meal("expired", { retrievedAt: longAgo })]);
  assert.deepEqual(await servableItems("evd-6"), [], "a 30-day-old official read has expired (14-day life)");
  assert.deepEqual((await servableItems("evd-6", { allowStale: true })).map((o) => o.id), ["expired"]);
});

test("TST-EVD-07 gsg_menu refuses a pre-Phase-1 evidence label on new writes", async () => {
  const sql = await getSql();
  await sql.query("insert into gsg_place (id, name) values ('evd-7', 'evd-7') on conflict (id) do nothing");
  await assert.rejects(
    sql.query("insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ('evd-7', 'VERIFIED', '', '[]', now() + interval '1 day')"),
    /gsg_menu_evidence_known/,
  );
});

test("TST-EVD-09 a menu stored before migration 0009 is checked once on first read; only passing meals are served", async () => {
  await menu("evd-9");
  const json = JSON.stringify([meal("kept"), meal("no-time", { retrievedAt: undefined }), meal("listing-official", { identity: "chain-listing" })]);
  const first = await itemsWithBackfill("evd-9", 4, json);
  assert.deepEqual(first.map((o) => o.id), ["kept"]);
  const sql = await getSql();
  assert.equal(Number((await sql.query<{ n: number }>("select count(*)::int as n from gsg_menu_item where menu_key = 'evd-9'"))[0].n), 1);
  const again = await itemsWithBackfill("evd-9", 4, json);
  assert.deepEqual(again.map((o) => o.id), ["kept"], "no second backfill");
  assert.deepEqual(await itemsWithBackfill("evd-9b", 1, "not json"), []);
});
