import assert from "node:assert/strict";
import { test } from "node:test";
import {
  boxAround,
  covers,
  displayName,
  GOVERNMENT_SOURCES,
  governmentSourcesAt,
  kindsForCategory,
  rowPlace,
  socrataQuery,
} from "./place-sources.ts";

const nyc = GOVERNMENT_SOURCES.find((s) => s.id === "nyc-doh")!;

test("RM-SRC-01: government source coverage and names", () => {
  assert.ok(covers(nyc, 40.7555, -73.8861), "Jackson Heights");
  assert.ok(!covers(nyc, 40.6935, -73.354), "Long Island is outside NYC");
  assert.deepEqual(governmentSourcesAt(41.88, -87.63).map((s) => s.id).includes("nyc-doh"), false);
  assert.equal(displayName("MAKARA"), "Makara");
  assert.equal(displayName("MR. CEBA'S BBQ OF NYC"), "Mr. Ceba's BBQ of NYC");
  assert.equal(displayName("EL QUETZALITO PANADERIA"), "El Quetzalito Panaderia");
  assert.equal(displayName("Gianni Pizza"), "Gianni Pizza", "mixed case is kept as published");
  assert.deepEqual(kindsForCategory("Coffee/Tea"), ["cafe"]);
  assert.deepEqual(kindsForCategory("Bakery Products/Desserts"), ["bakery"]);
  assert.deepEqual(kindsForCategory("Latin American"), ["restaurant"]);
  assert.equal(kindsForCategory("School Cafeteria"), null, "not open to the public");
  assert.equal(kindsForCategory("Nursing Home"), null);
  assert.deepEqual(kindsForCategory("Grocery Store"), ["supermarket"]);
  assert.deepEqual(kindsForCategory("", "convenience"), ["convenience"]);
});

test("RM-SRC-02: the SoQL query keeps active places only and quotes words safely", () => {
  const url = new URL(
    socrataQuery(nyc, { box: boxAround(40.7555, -73.8861, 1.5), words: ["o'neill's"] }, Date.parse("2026-12-22")),
  );
  assert.equal(url.host, "data.cityofnewyork.us");
  assert.equal(url.pathname, "/resource/43nn-pn8j.json");
  const where = url.searchParams.get("$where") ?? "";
  assert.match(where, /latitude::number between 40\.7337\d+ and 40\.7772\d+/);
  assert.match(where, /upper\(dba\) like '%O''NEILL''S%'/);
  assert.match(where, /inspection_date > '2024-12-2\d'/, "inspected in the last 24 months");
  assert.match(where, /inspection_date = '1900-01-01T00:00:00.000'/, "new places not yet inspected are kept");
  assert.equal(url.searchParams.get("$group"), url.searchParams.get("$select"));
});

test("RM-SRC-03: a published row becomes a place (Makara, NYC inspections, 2026-09-17)", () => {
  const place = rowPlace(nyc, {
    camis: "50148906",
    dba: "MAKARA",
    boro: "Queens",
    building: "81-14",
    street: "NORTHERN BOULEVARD",
    zipcode: "11372",
    cuisine_description: "Latin American",
    latitude: "40.755470504891",
    longitude: "-73.886063317315",
  });
  assert.ok(place);
  assert.equal(place.id, "nyc-doh-50148906");
  assert.equal(place.name, "Makara");
  assert.equal(place.detail, "81-14 Northern Boulevard, Queens");
  assert.deepEqual(place.kinds, ["restaurant"]);
  assert.equal(place.foodService, "kitchen");
  assert.equal(rowPlace(nyc, { camis: "1", dba: "NO POINT", latitude: "0", longitude: "0" }), null);
});

test("RM-SRC-04: lists with a point column read and query the same way", () => {
  const src = {
    id: "x-food",
    label: "x",
    attribution: "x",
    region: "IL",
    domain: "data.example.gov",
    dataset: "abcd-1234",
    box: [41.6, -87.9, 42.1, -87.5] as [number, number, number, number],
    fields: { id: "license_", name: "dba_name", point: "location", date: "inspection_date", category: "facility_type" },
    activeMonths: 24,
    perInspection: true,
  };
  const url = new URL(socrataQuery(src, { box: [41.8, -87.7, 41.9, -87.6] }));
  assert.match(url.searchParams.get("$where") ?? "", /within_box\(location, 41\.900000, -87\.700000, 41\.800000, -87\.600000\)/);
  assert.equal(url.searchParams.get("$group"), null, "point columns are de-duplicated after reading");
  assert.equal(url.searchParams.get("$order"), "inspection_date DESC", "latest visits first");
  const a = rowPlace(src, { license_: "9", dba_name: "TACO SPOT", facility_type: "Restaurant", location: { type: "Point", coordinates: [-87.65, 41.85] } });
  assert.equal(a?.name, "Taco Spot");
  assert.equal(a?.lat, 41.85);
  const b = rowPlace(src, { license_: "10", dba_name: "LINCOLN ELEMENTARY", facility_type: "School", location: { latitude: "41.85", longitude: "-87.65" } });
  assert.equal(b, null, "schools are left out");
  const c = rowPlace(src, { license_: "11", dba_name: "SEQUOYAH ELEMENTARY", facility_type: "Food Service", location: { latitude: "41.85", longitude: "-87.65" } });
  assert.equal(c, null, "a school kitchen is left out by its name too");
  assert.throws(() => socrataQuery({ ...src, fields: { ...src.fields, name: "x; drop" } }, {}));
});
