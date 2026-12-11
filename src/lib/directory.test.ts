/** Place directory (DEC-047): import, refresh identity rules, discovery inside coverage. PGLite, same SQL as Neon. */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import {
  directoryNear,
  directoryTown,
  finishDirectoryRelease,
  forgetDirectoryCoverage,
  kindsForCategory,
  upsertDirectoryBatch,
  type DirectoryInput,
} from "./directory.ts";
import { fromDirectory, stateAt } from "./discovery.ts";

// West Babylon, NY.
const LAT = 40.7182;
const LNG = -73.3543;

function row(
  id: string,
  name: string,
  dLat: number,
  dLng: number,
  extra: Partial<DirectoryInput> = {},
): DirectoryInput {
  return {
    id,
    name,
    lat: LAT + dLat,
    lng: LNG + dLng,
    category: "restaurant",
    kinds: "restaurant",
    address: "1 Main St",
    locality: "West Babylon",
    postcode: "11704",
    phone: "+16315550100",
    website: null,
    brand: null,
    brand_wikidata: null,
    confidence: 0.9,
    open: true,
    ...extra,
  };
}

test("TST-DIR-01 categories: food establishments kept, bars, dessert shops and EV chargers left out", () => {
  assert.deepEqual(kindsForCategory(["food_and_drink", "restaurant", "asian_restaurant"]), [
    "restaurant",
  ]);
  assert.deepEqual(kindsForCategory(["food_and_drink", "casual_eatery", "delicatessen"]), ["deli"]);
  assert.deepEqual(kindsForCategory(["food_and_drink", "casual_eatery", "diner"]), ["restaurant"]);
  assert.deepEqual(kindsForCategory(["food_and_drink", "casual_eatery", "fast_food_restaurant"]), [
    "fast_food",
  ]);
  assert.deepEqual(
    kindsForCategory(["food_and_drink", "non_alcoholic_beverage_venue", "smoothie_juice_bar"]),
    ["cafe"],
  );
  assert.deepEqual(
    kindsForCategory(["travel_and_transportation", "fueling_station", "gas_station"]),
    ["fuel"],
  );
  assert.deepEqual(kindsForCategory(["shopping", "convenience_store"]), ["convenience"]);
  assert.equal(kindsForCategory(["food_and_drink", "alcoholic_beverage_venue", "bar"]), null);
  assert.equal(kindsForCategory(["food_and_drink", "casual_eatery", "dessert_shop"]), null);
  assert.equal(
    kindsForCategory(["travel_and_transportation", "fueling_station", "ev_charging_station"]),
    null,
  );
  assert.equal(kindsForCategory(["shopping", "food_and_beverage_store", "liquor_store"]), null);
});

test("TST-DIR-02 refresh keeps intelligence: unlisted not deleted, id changes linked one-to-one, ambiguous never merged", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_directory where region = 'TST'");
  await upsertDirectoryBatch(
    sql,
    [
      row("ov-a", "Joe's Deli", 0.001, 0),
      row("ov-b", "Sal's Pizza", 0.002, 0),
      row("ov-c", "Twin Diner", 0.003, 0),
      row("ov-d", "Twin Diner", 0.0031, 0),
      row("ov-gone", "Old Grill", 0.004, 0),
      row("ov-closed-new", "Never Open", 0.005, 0, { open: false }),
    ],
    "TST",
    "r1",
  );
  await finishDirectoryRelease(sql, "TST", "r1");
  const first = await sql.query<{ id: string }>(
    "select id from gsg_directory where region = 'TST' order by id",
  );
  assert.deepEqual(
    first.map((r) => r.id),
    ["ov-a", "ov-b", "ov-c", "ov-d", "ov-gone"],
    "a closed record is never inserted",
  );

  // Release 2: Sal's has a new id, both Twin Diners get new ids (ambiguous), Old Grill disappears, Joe's closes.
  await upsertDirectoryBatch(
    sql,
    [
      row("ov-a", "Joe's Deli", 0.001, 0, { open: false }),
      row("ov-b2", "Sal's Pizza", 0.0021, 0),
      row("ov-c2", "Twin Diner", 0.003, 0),
      row("ov-d2", "Twin Diner", 0.0031, 0),
    ],
    "TST",
    "r2",
  );
  await finishDirectoryRelease(sql, "TST", "r2");
  const all = await sql.query<{
    id: string;
    open: boolean;
    listed: boolean;
    legacy_ids: string[];
    superseded_by: string | null;
  }>("select id, open, listed, legacy_ids, superseded_by from gsg_directory where region = 'TST'");
  const by = Object.fromEntries(all.map((r) => [r.id, r]));
  assert.equal(by["ov-a"].open, false, "closed in the new release: kept, not shown");
  assert.equal(by["ov-gone"].listed, false, "missing from the release: unlisted, not deleted");
  assert.deepEqual(by["ov-b2"].legacy_ids, ["ov-b"], "new id linked to the old one");
  assert.equal(by["ov-b"].superseded_by, "ov-b2");
  assert.deepEqual(by["ov-c2"].legacy_ids, [], "two candidates: ambiguous, not merged");
  assert.equal(by["ov-c"].superseded_by, null);
});

test("TST-DIR-03 an earlier map record with a saved menu is linked only on a unique same-name match", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_directory where region = 'TST2'");
  for (const [id, name, dLat] of [
    ["osm-node-1", "Corner Bagels", 0.0101],
    ["osm-node-2", "Far Away Cafe", 0.02],
  ] as const) {
    await sql.query(
      "insert into gsg_place (id, name, lat, lng) values ($1, $2, $3, $4) on conflict (id) do update set name = excluded.name, lat = excluded.lat, lng = excluded.lng",
      [id, name, LAT + dLat, LNG],
    );
    await sql.query(
      "insert into gsg_menu (place_id, evidence, note, orders_json, expires_at) values ($1, 'OFFICIAL_ESTABLISHMENT', '', '[]', now() + interval '1 day') on conflict (place_id) do nothing",
      [id],
    );
  }
  await upsertDirectoryBatch(
    sql,
    [row("ov-bagel", "Corner Bagels", 0.01, 0), row("ov-far", "Far Away Cafe", 0.03, 0)],
    "TST2",
    "r1",
  );
  await finishDirectoryRelease(sql, "TST2", "r1");
  const rows = await sql.query<{ id: string; legacy_ids: string[] }>(
    "select id, legacy_ids from gsg_directory where region = 'TST2' order by id",
  );
  assert.deepEqual(rows.find((r) => r.id === "ov-bagel")?.legacy_ids, ["osm-node-1"]);
  assert.deepEqual(
    rows.find((r) => r.id === "ov-far")?.legacy_ids,
    [],
    "1.1 km apart: not the same place",
  );
});

test("TST-DIR-04 discovery inside coverage reads the directory: lanes, address, phone, aliases, town centre", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_directory where region = 'NY'");
  await upsertDirectoryBatch(
    sql,
    [
      row("ov-gas", "Speedy Fuel", 0.004, 0.002, { kinds: "fuel", category: "gas_station" }),
      row("ov-store", "Corner Mart", 0.005, 0.001, {
        kinds: "convenience",
        category: "convenience_store",
      }),
      row("ov-diner", "Babylon Diner", 0.006, 0.002, {
        kinds: "restaurant",
        category: "diner",
        website: "https://babylondiner.example/",
      }),
      row("ov-deli", "Hero Deli", 0.003, -0.002, { kinds: "deli", category: "delicatessen" }),
      row("ov-far", "Montauk Grill", 0.2, 1.5),
      row("ov-south", "Shore Clams", -0.02, -0.02),
      row("ov-closed", "Shut Cafe", 0.001, 0.001, { open: false }),
    ],
    "NY",
    "r1",
  );
  await finishDirectoryRelease(sql, "NY", "r1");
  forgetDirectoryCoverage();
  assert.equal((await stateAt(LAT, LNG))?.state, "NY");
  const near = await directoryNear(LAT, LNG, 6);
  assert.equal(
    near.some((r) => r.id === "ov-far"),
    false,
    "beyond 6 miles",
  );
  const result = await fromDirectory(LAT, LNG);
  assert.ok(result, "covered");
  assert.equal(result.provider, "overture");
  const ids = result.places.map((p) => p.id);
  assert.ok(ids.includes("ov-gas") && ids.includes("ov-diner") && ids.includes("ov-deli"));
  assert.equal(ids.includes("ov-closed"), false, "closed places never reach customers");
  const gas = result.places.find((p) => p.id === "ov-gas");
  assert.equal(gas?.lane, "quick");
  const diner = result.places.find((p) => p.id === "ov-diner");
  assert.equal(diner?.lane, "lunch");
  assert.equal(diner?.detail, "1 Main St");
  assert.equal(diner?.phone, "+16315550100");
  assert.equal(diner?.website, "https://babylondiner.example/");
  assert.ok((diner?.miles ?? 9) < 1);
  assert.equal(await fromDirectory(39.74, -104.99), null, "Denver is outside coverage");
  const town = await directoryTown("West Babylon, NY");
  assert.ok(
    town && Math.abs(town.lat - LAT) < 0.01,
    "town centre from the directory's own addresses",
  );
});

test("TST-DIR-05 the nearest location of every chain is returned even past the per-kind cap (DEC-050)", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_directory where region = 'NY'");
  const delis = Array.from({ length: 6 }, (_, i) =>
    row(`ov-deli-${i}`, `Corner Deli ${i}`, 0.001 * (i + 1), 0, { kinds: "deli", category: "deli" }),
  );
  await upsertDirectoryBatch(
    sql,
    [
      ...delis,
      row("ov-jm-1", "Jersey Mike's", 0.03, 0, { kinds: "deli", category: "sandwich_shop", brand: "Jersey Mike's Subs" }),
      row("ov-jm-2", "Jersey Mike's Subs", 0.05, 0, { kinds: "deli", category: "sandwich_shop" }),
      row("ov-solo", "Lone Deli", 0.04, 0, { kinds: "deli", category: "deli" }),
    ],
    "NY",
    "r2",
  );
  await finishDirectoryRelease(sql, "NY", "r2");
  const ids = (await directoryNear(LAT, LNG, 6, 3)).map((r) => r.id);
  assert.ok(ids.includes("ov-jm-1"), "nearest Jersey Mike's returned beyond the 3 nearest delis");
  assert.equal(ids.includes("ov-jm-2"), false, "one location per chain (brand and name match)");
  assert.equal(ids.includes("ov-solo"), false, "a single-location place stays under the cap");
  assert.equal(ids.filter((id) => id.startsWith("ov-deli-")).length, 3);
});
