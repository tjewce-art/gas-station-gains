/** Saved menus are reused instead of researched again (DEC-045), but never on a shared domain alone. PGLite, same SQL as Neon. */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { sameSiteMenuKey, sharedMenuPage } from "./place-registry.ts";

const SITE = "https://www.bakery-chain.example/";

test("TST-RES-30 same website, same name, nearby: the fresh saved menu is reused; misses and expired menus are not", async () => {
  const sql = await getSql();
  const row = (id: string, website: string, name = "Bakery Cafe", lat = 41.88, lng = -87.63) =>
    sql.query(
      "insert into gsg_place (id, name, lat, lng, place_json) values ($1, $2, $3, $4, $5) on conflict (id) do update set name = excluded.name, lat = excluded.lat, lng = excluded.lng, place_json = excluded.place_json",
      [id, name, lat, lng, JSON.stringify({ id, website })],
    );
  const menu = (id: string, evidence: string, days: number, source = `${SITE}menu`) =>
    sql.query(
      `insert into gsg_menu (place_id, evidence, note, source_url, orders_json, expires_at) values ($1, $2, '', $4, '[]', now() + ($3 || ' days')::interval) on conflict (place_id) do update set evidence = excluded.evidence, source_url = excluded.source_url, expires_at = excluded.expires_at`,
      [id, evidence, String(days), source],
    );
  const here = (id: string, website = SITE, name = "Bakery Cafe", lat = 41.9, lng = -87.65) => ({
    id,
    website,
    name,
    lat,
    lng,
  });
  await row("site-a", SITE);
  await row("site-c", "https://other.example/");
  assert.equal(await sameSiteMenuKey(here("site-b")), null, "nothing saved yet");
  await menu("site-a", "INSUFFICIENT", 1);
  assert.equal(await sameSiteMenuKey(here("site-b")), null, "a miss is not a menu");
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", -1);
  assert.equal(await sameSiteMenuKey(here("site-b")), null, "an expired menu is not reused");
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", 14);
  assert.equal(await sameSiteMenuKey(here("site-b")), "site-a");
  assert.equal(
    await sameSiteMenuKey(here("site-b", SITE, "Bakery Café!")),
    "site-a",
    "punctuation and accents in names are ignored",
  );
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", 14, `${SITE}locations/downtown/menu`);
  assert.equal(
    await sameSiteMenuKey(here("site-b")),
    null,
    "a location page is not shared evidence",
  );
  await menu(
    "site-a",
    "OFFICIAL_ESTABLISHMENT",
    14,
    "https://www.toasttab.com/bakery-cafe-downtown",
  );
  assert.equal(
    await sameSiteMenuKey(here("site-b")),
    null,
    "an ordering platform page is per store",
  );
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", 14);
  assert.equal(
    await sameSiteMenuKey(here("site-c", "https://other.example/")),
    null,
    "a different site is never matched",
  );
});

test("TST-RES-31 a shared domain alone is not evidence of an identical menu", async () => {
  // site-a (Chicago, 'Bakery Cafe', fresh menu) comes from TST-RES-30's state; re-seed to be order-independent.
  const sql = await getSql();
  await sql.query(
    "insert into gsg_place (id, name, lat, lng, place_json) values ('site-a', 'Bakery Cafe', 41.88, -87.63, $1) on conflict (id) do update set name = excluded.name, lat = excluded.lat, lng = excluded.lng, place_json = excluded.place_json",
    [JSON.stringify({ id: "site-a", website: SITE })],
  );
  await sql.query(
    "insert into gsg_menu (place_id, evidence, note, source_url, orders_json, expires_at) values ('site-a', 'OFFICIAL_ESTABLISHMENT', '', 'https://www.bakery-chain.example/menu', '[]', now() + interval '14 days') on conflict (place_id) do update set evidence = excluded.evidence, source_url = excluded.source_url, expires_at = excluded.expires_at",
  );
  assert.equal(
    await sameSiteMenuKey({
      id: "x1",
      website: SITE,
      name: "Bakery Express",
      lat: 41.9,
      lng: -87.65,
    }),
    null,
    "a different concept on the same group site",
  );
  assert.equal(
    await sameSiteMenuKey({ id: "x2", website: SITE, name: "Bakery Cafe", lat: 40.71, lng: -74.0 }),
    null,
    "the same name in another region (regional menus and franchise exceptions)",
  );
  assert.equal(
    await sameSiteMenuKey({ id: "x3", website: null, name: "Bakery Cafe", lat: 41.9, lng: -87.65 }),
    null,
  );
});

test("TST-RES-32 a menu page counts as shared only when it is a plain page of the listed site", () => {
  assert.equal(sharedMenuPage("https://www.joes.example/menu", "https://joes.example/"), true);
  assert.equal(sharedMenuPage("https://joes.example/menu.pdf", "https://www.joes.example"), true);
  assert.equal(
    sharedMenuPage("https://joes.example/menu?store=12", "https://joes.example/"),
    false,
  );
  assert.equal(
    sharedMenuPage("https://joes.example/#/menu/brooklyn", "https://joes.example/"),
    false,
  );
  assert.equal(
    sharedMenuPage("https://joes.example/locations/babylon", "https://joes.example/"),
    false,
  );
  assert.equal(
    sharedMenuPage("https://joes.example/store/1043/menu", "https://joes.example/"),
    false,
  );
  assert.equal(sharedMenuPage("https://joes.example/order-online", "https://joes.example/"), false);
  assert.equal(sharedMenuPage("https://order.toasttab.com/joes", "https://joes.example/"), false);
  assert.equal(sharedMenuPage(null, "https://joes.example/"), false);
});
