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

test("TST-DIR-06 chains are detected from the directory, not typed by hand (DEC-051)", async () => {
  const { detectChains, loadChainRegistry, registrableDomain } = await import("./chain-registry.ts");
  const { franchiseKey, recognizedChain, officialDomains, chainKind } = await import("./chains.ts");
  assert.equal(registrableDomain("https://locations.krispykrunchy.com/ny/buffalo/418"), "krispykrunchy.com");
  assert.equal(registrableDomain("not a url"), null);
  const sql = await getSql();
  await sql.query("delete from gsg_directory where region = 'NY'");
  const at = (i: number) => 0.001 * i;
  await upsertDirectoryBatch(
    sql,
    [
      // A regional chain nobody typed in: three locations on its own domain, one with a brand.
      row("kk1", "Krispy Krunchy Chicken", at(1), 0, { kinds: "fast_food", website: "https://locations.krispykrunchy.com/ny/a" }),
      row("kk2", "Krispy Krunchy Chicken", at(2), 0, { kinds: "fast_food", website: "https://locations.krispykrunchy.com/ny/b", brand: "Krispy Krunchy Chicken" }),
      row("kk3", "Krispy Krunchy Chicken #7", at(3), 0, { kinds: "fast_food", website: "https://www.krispykrunchy.com/" }),
      // Same name, unrelated businesses on their own sites: not a chain.
      row("cw1", "China Wok", at(4), 0, { website: "https://chinawokbabylon.com/" }),
      row("cw2", "China Wok", at(5), 0, { website: "https://chinawokislip.com/" }),
      row("cw3", "China Wok", at(6), 0, { website: "https://chinawok-nyc.com/" }),
      // Same name on a shared ordering platform: not a chain.
      row("pp1", "Pizza Place", at(7), 0, { website: "https://www.facebook.com/a" }),
      row("pp2", "Pizza Place", at(8), 0, { website: "https://www.facebook.com/b" }),
      row("pp3", "Pizza Place", at(9), 0, { website: "https://www.facebook.com/c" }),
      // Two locations only: below the threshold.
      row("dd1", "Duo Deli", at(10), 0, { kinds: "deli", website: "https://duodeli.com/1" }),
      row("dd2", "Duo Deli", at(11), 0, { kinds: "deli", website: "https://duodeli.com/2" }),
      // Fuel brand: registered like every chain; its food class decides research (DEC-052).
      row("sh1", "Shell", at(12), 0, { kinds: "fuel", website: "https://find.shell.com/1" }),
      row("sh2", "Shell", at(13), 0, { kinds: "fuel", website: "https://find.shell.com/2" }),
      row("sh3", "Shell", at(14), 0, { kinds: "fuel", website: "https://find.shell.com/3" }),
      // A hand-listed chain keeps its slug.
      row("jm1", "Jersey Mike's Subs", at(15), 0, { kinds: "deli", website: "https://www.jerseymikes.com/1" }),
      row("jm2", "Jersey Mike's", at(16), 0, { kinds: "deli", website: "https://www.jerseymikes.com/2" }),
      row("jm3", "Jersey Mike's", at(17), 0, { kinds: "deli", website: "https://www.jerseymikes.com/3" }),
    ],
    "NY",
    "r3",
  );
  await finishDirectoryRelease(sql, "NY", "r3"); // detects chains
  assert.ok((await detectChains(sql)) >= 2, "rebuild is repeatable");
  await loadChainRegistry();
  assert.equal(franchiseKey("Krispy Krunchy Chicken"), "krispykrunchy.com");
  assert.equal(recognizedChain("Krispy Krunchy Chicken #12"), "krispykrunchy.com", "store numbers ignored");
  assert.deepEqual(officialDomains("krispykrunchy.com"), ["krispykrunchy.com"]);
  assert.equal(chainKind("krispykrunchy.com"), "restaurant");
  assert.equal(franchiseKey("China Wok"), null, "shared name, different owners");
  assert.equal(franchiseKey("Pizza Place"), null, "shared platform is not a chain");
  assert.equal(franchiseKey("Duo Deli"), null, "below three locations");
  assert.equal(chainKind(franchiseKey("Shell") ?? ""), "convenience", "fuel brands are registered too; their food class decides research (DEC-052)");
  assert.equal(franchiseKey("Jersey Mike's"), "jersey-mikes", "hand-listed slug kept");
  const { chainCoverage, chainLocationRows } = await import("./chain-registry.ts");
  const report = await chainCoverage();
  const kk = report.chains.find((c) => c.slug === "krispykrunchy.com");
  assert.equal(kk?.failure, "not_researched", "the gap list names the regional chain nobody typed in");
  assert.equal(kk?.locations, 3);
  assert.equal(kk?.menuRead, 0);
  const sample = await chainLocationRows("krispykrunchy.com");
  assert.equal(sample.total, 3, "every location of the chain, by name key or domain");
  // A chain that disappears from the directory is marked, never deleted.
  await sql.query("update gsg_directory set open = false where id like 'kk%'");
  await detectChains(sql);
  const kept = await sql.query<{ detected: boolean }>(
    "select detected from gsg_chain_registry where domain = 'krispykrunchy.com'",
  );
  assert.equal(kept[0]?.detected, false);
});
