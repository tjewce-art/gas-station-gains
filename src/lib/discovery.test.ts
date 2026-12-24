/** Map discovery: every kind of food establishment, nearest rings, duplicates merged, honest failures (TST-DISC-10…13). */
import assert from "node:assert/strict";
import test from "node:test";
import { discover, mergeDuplicates, placesFromElements, unionQuery, type OsmElement } from "./discovery.ts";

const O = { lat: 40.0, lng: -75.0 };
const el = (id: number, name: string, tags: Record<string, string>, dLat = 0.001): OsmElement => ({ type: "node", id, lat: O.lat + dLat, lon: O.lng, tags: { name, ...tags } });

test("TST-DISC-10 one query covers restaurants, cafés, delis, bakeries, grocery, convenience and fuel", () => {
  const q = unionQuery(O.lat, O.lng, 1600);
  for (const kind of ["restaurant", "cafe", "fast_food", "fuel", "convenience", "deli", "supermarket", "bakery"]) assert.ok(q.includes(kind), kind);
  const places = placesFromElements([el(1, "Athena Diner", { amenity: "restaurant", cuisine: "greek" }), el(2, "Corner Cafe", { amenity: "cafe" }), el(3, "ShopRite", { shop: "supermarket" })], O.lat, O.lng);
  assert.deepEqual(places.map((p) => [p.name, p.foodService]), [["Athena Diner", "kitchen"], ["Corner Cafe", "limited"], ["ShopRite", "packaged"]]);
});

test("TST-DISC-11 one establishment mapped twice is merged; different places nearby are not", () => {
  const places = placesFromElements(
    [
      el(1, "Wawa", { amenity: "fuel" }),
      { type: "way", id: 9, center: { lat: O.lat + 0.0012, lon: O.lng }, tags: { name: "Wawa", shop: "convenience", website: "https://www.wawa.com/stores/1" } },
      el(3, "Wawa", { shop: "convenience" }, 0.02),
      el(4, "Joe's Pizza", { amenity: "restaurant" }, 0.0011),
    ],
    O.lat,
    O.lng,
  );
  const wawas = places.filter((p) => p.name === "Wawa");
  assert.equal(wawas.length, 2, "the store 1.4 miles away is another place");
  assert.deepEqual(wawas[0].kinds.sort(), ["convenience", "fuel"]);
  assert.equal(wawas[0].website, "https://www.wawa.com/stores/1");
  assert.equal(mergeDuplicates(places).length, places.length, "idempotent");
});

// Discovery tests fake the map; government lists would answer over the real network (DEC-080).
process.env.GSG_GOVERNMENT_SOURCES = "off";

test("TST-DISC-12 a failing mirror falls through to the next; partial answers are reported, never hidden", async () => {
  const real = globalThis.fetch;
  const calls: string[] = [];
  const answer = (elements: OsmElement[]) => new Response(JSON.stringify({ elements }), { status: 200 });
  try {
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push(u);
      if (!u.includes("interpreter")) return new Response("[]", { status: 200 });
      if (u.includes("private.coffee")) return new Response("busy", { status: 429 });
      const body = String(init?.body ?? "");
      if (body.includes("9656")) return new Response("busy", { status: 504 }); // outer ring never answers
      return answer([el(1, "Athena Diner", { amenity: "restaurant" })]);
    }) as typeof fetch;
    const r = await discover(O.lat, O.lng);
    assert.equal(r.places.length, 1);
    assert.match(r.error ?? "", /farther places may be missing/);
    assert.ok(calls.some((c) => c.includes("mail.ru")), "fell through to the next mirror");

    globalThis.fetch = (async () => new Response("busy", { status: 503 })) as typeof fetch;
    const none = await discover(42.5, -73.5);
    assert.equal(none.places.length, 0);
    assert.match(none.error ?? "", /No saved town was substituted/);
  } finally {
    globalThis.fetch = real;
  }
});

test("TST-DISC-13 when the live map fails, only places already found around this same point are offered", async () => {
  const { rememberPlaces, knownPlacesNear } = await import("./place-registry.ts");
  const place = (id: string, lat: number, lng: number) => ({ id, name: id, miles: 0, lane: "lunch" as const, detail: "Nearby", lat, lng, kinds: ["restaurant"], foodService: "kitchen" as const, mapsUrl: "" });
  await rememberPlaces([place("osm-node-501", 35.001, -90.0), place("osm-node-502", 35.05, -90.0), place("osm-node-503", 35.3, -90.0)]);
  // One batched statement handles a full answer, including a place listed twice.
  const many = Array.from({ length: 300 }, (_, i) => place(`osm-node-9${i}`, 40.0 + i * 0.0001, -90.0));
  const t0 = Date.now();
  await rememberPlaces([...many, many[0]]);
  assert.ok(Date.now() - t0 < 3000, `300 places stored in ${Date.now() - t0} ms`);
  assert.equal((await knownPlacesNear(40.0, -90.0)).length, 40, "all stored; at most 40 offered");
  const known = await knownPlacesNear(35.0, -90.0);
  assert.deepEqual(known.map((p) => p.id), ["osm-node-501", "osm-node-502"], "within 6 miles of this point, nearest first; 20 miles away is excluded");
  assert.equal((await knownPlacesNear(36.0, -90.0)).length, 0, "another location's places are never offered");
});
