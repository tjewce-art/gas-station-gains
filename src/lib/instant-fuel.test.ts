import assert from "node:assert/strict";
import test from "node:test";
import { researchPlace } from "./menu-intel.ts";

test("a place with no menu source gets no invented meals", async () => {
  const key = process.env.XAI_API_KEY;
  delete process.env.XAI_API_KEY;
  const started = Date.now();
  const result = await researchPlace({
    id: "no-menu-deli",
    name: "Local Deli",
    miles: 0.4,
    lane: "lunch",
    detail: "Deli",
    lat: 40.7,
    lng: -73.4,
    cuisine: "deli",
    kinds: ["restaurant"],
    foodService: "kitchen",
    mapsUrl: "https://maps.google.com",
  });
  const ms = Date.now() - started;
  assert.equal(result.orders.length, 0);
  assert.equal(result.evidence, "INSUFFICIENT_INFORMATION");
  assert.ok(ms < 8000, `withheld in ${ms}ms`);
  if (key) process.env.XAI_API_KEY = key;
});
