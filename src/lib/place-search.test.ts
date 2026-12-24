import assert from "node:assert/strict";
import { test } from "node:test";
import { missingFromDirectory, placesFromElements, sameEstablishment, unionQuery } from "./discovery.ts";
import { nameMatches, nameQuery, nominatimElements, searchWords } from "./place-search.ts";

// DEC-079 (owner 2026-12-22): Makara, 81-14 Northern Blvd, Jackson Heights, was not in the Overture directory.
const JH = { lat: 40.7561, lng: -73.8852 };

test("RM-FIND-01: search words are plain, short and safe inside a map query", () => {
  assert.deepEqual(searchWords("  Makara "), ["makara"]);
  assert.deepEqual(searchWords("Lindy’s Deli!"), ["lindy's", "deli"]);
  assert.deepEqual(searchWords('a"];out;(node(1);'), ["a", "out", "node", "1"]);
  assert.equal(searchWords("one two three four five six seven").length, 5);
  const q = nameQuery(["makara"], JH.lat, JH.lng);
  assert.match(q, /\["name"~"makara",i\]/);
  assert.match(q, /nightclub/, "a lounge or club can be found by name");
  assert.match(q, /around:48270,40\.75610,-73\.88520/);
  assert.doesNotMatch(q, /"\]\s*;out;/);
});

test("RM-FIND-02: every searched word must appear in the name", () => {
  assert.equal(nameMatches("Makara Restaurant & Lounge", ["makara"]), true);
  assert.equal(nameMatches("Macaroni Grill", ["makara"]), false);
  assert.equal(nameMatches("Lindy's Deli", ["lindy's", "deli"]), true);
});

test("RM-FIND-03: Nominatim answers become map places with the same ids as Overpass", () => {
  const elements = nominatimElements([
    {
      osm_type: "node",
      osm_id: 123,
      lat: "40.7562",
      lon: "-73.8851",
      category: "amenity",
      type: "nightclub",
      name: "Sample Lounge",
      address: { house_number: "81-14", road: "Northern Boulevard", suburb: "Jackson Heights" },
      extratags: { cuisine: "latin_american", website: "https://example.com" },
    },
    { osm_type: "node", osm_id: 5, lat: "40.75", lon: "-73.88", category: "shop", type: "hardware", name: "Tools" },
  ]);
  assert.equal(elements.length, 1, "only food places");
  const [place] = placesFromElements(elements, JH.lat, JH.lng, 30);
  assert.equal(place.id, "osm-node-123");
  assert.equal(place.detail, "81-14 Northern Boulevard Jackson Heights");
  assert.ok(place.kinds.includes("restaurant"), "a club with a cuisine serves food");
  assert.equal(place.foodService, "kitchen");
});

test("RM-FIND-04: a bar with no food on its record stays a bar; search reaches past 6 miles", () => {
  const far = { type: "node", id: 9, lat: JH.lat + 0.2, lon: JH.lng, tags: { name: "Far Diner", amenity: "restaurant" } };
  const bar = { type: "node", id: 8, lat: JH.lat, lon: JH.lng, tags: { name: "Just Drinks", amenity: "bar" } };
  assert.equal(placesFromElements([far], JH.lat, JH.lng).length, 0, "area search: 6 miles");
  assert.equal(placesFromElements([far], JH.lat, JH.lng, 30).length, 1, "name search: 30 miles");
  const [b] = placesFromElements([bar], JH.lat, JH.lng);
  assert.deepEqual(b.kinds, ["bar"]);
  assert.equal(b.foodService, "none");
  assert.match(unionQuery(JH.lat, JH.lng, 1600), /\["amenity"~"\^\(bar\|pub\|nightclub\|biergarten\)\$"\]\["cuisine"\]/);
});

test("RM-FIND-05: gap fill adds only places the directory lacks", () => {
  const gianni = { name: "Gianni Pizza of Jackson Heights", lat: 40.75605, lng: -73.88515 };
  assert.equal(sameEstablishment(gianni, { name: "Gianni's Pizza", lat: 40.7561, lng: -73.8852 }), true);
  assert.equal(sameEstablishment(gianni, { name: "Black Thai", lat: 40.7561, lng: -73.8852 }), false);
  assert.equal(
    sameEstablishment(gianni, { name: "Gianni Pizza", lat: 40.78, lng: -73.8852 }),
    false,
    "same name 1.6 miles away is another place",
  );
  const map = placesFromElements(
    [
      { type: "node", id: 1, lat: 40.7561, lon: -73.8852, tags: { name: "Gianni's Pizza", amenity: "restaurant" } },
      { type: "node", id: 2, lat: 40.7562, lon: -73.8851, tags: { name: "New Place", amenity: "restaurant" } },
      { type: "node", id: 3, lat: 40.757, lon: -73.886, tags: { name: "McDonald's", amenity: "fast_food" } },
    ],
    JH.lat,
    JH.lng,
  );
  const mcd = { name: "McDonalds", lat: 40.7571, lng: -73.8861 };
  assert.deepEqual(
    missingFromDirectory([gianni, mcd], map).map((p) => p.name),
    ["New Place"],
    "a chain location the directory lists under another spelling is the same place",
  );
  assert.deepEqual(
    missingFromDirectory([gianni], map).map((p) => p.name),
    ["New Place", "McDonald's"],
    "a chain location the directory lacks is added like any other (DEC-080)",
  );
});
