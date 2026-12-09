/** Saved menus are reused instead of researched again (DEC-045). PGLite, same SQL as Neon. */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { sameSiteMenuKey } from "./place-registry.ts";

const SITE = "https://www.bakery-chain.example/";

test("TST-RES-30 a location listing the same website finds that site's fresh saved menu; misses and expired menus are not reused", async () => {
  const sql = await getSql();
  const row = (id: string, website: string) =>
    sql.query(
      "insert into gsg_place (id, name, place_json) values ($1, 'Bakery Cafe', $2) on conflict (id) do update set place_json = excluded.place_json",
      [id, JSON.stringify({ id, website })],
    );
  const menu = (id: string, evidence: string, days: number) =>
    sql.query(
      `insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ($1, $2, '', '[]', now() + ($3 || ' days')::interval) on conflict (place_id) do update set evidence = excluded.evidence, expires_at = excluded.expires_at`,
      [id, evidence, String(days)],
    );
  await row("site-a", SITE);
  await row("site-b", SITE);
  await row("site-c", "https://other.example/");
  assert.equal(await sameSiteMenuKey(SITE, "site-b"), null, "nothing saved yet");
  await menu("site-a", "INSUFFICIENT", 1);
  assert.equal(await sameSiteMenuKey(SITE, "site-b"), null, "a miss is not a menu");
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", -1);
  assert.equal(await sameSiteMenuKey(SITE, "site-b"), null, "an expired menu is not reused");
  await menu("site-a", "OFFICIAL_ESTABLISHMENT", 14);
  assert.equal(await sameSiteMenuKey(SITE, "site-b"), "site-a");
  assert.equal(
    await sameSiteMenuKey("https://other.example/", "site-c"),
    null,
    "a different site is never matched",
  );
});
