import assert from "node:assert/strict";
import test from "node:test";
import { geocodePlace } from "./discovery.ts";

const expected: Record<string, string> = {
  "11751": "Islip",
  "11704": "West Babylon",
  "90210": "Beverly Hills",
  "33101": "Miami",
  "60601": "Chicago",
  "72701": "Fayetteville",
  "59001": "Absarokee",
  "00501": "Holtsville",
};

test("five-digit ZIP codes resolve locally, including a leading zero", async () => {
  const first = Date.now();
  const islip = await geocodePlace("11751");
  const loaded = Date.now() - first;
  assert.ok(islip);
  assert.match(islip.label, /Islip/);
  assert.ok(islip.lat > 40 && islip.lat < 41);
  assert.ok(islip.lng < -73 && islip.lng > -74);
  for (const [zip, city] of Object.entries(expected)) {
    const started = Date.now();
    const spot = await geocodePlace(zip);
    const ms = Date.now() - started;
    assert.ok(spot, zip);
    assert.match(spot.label, new RegExp(city));
    assert.ok(ms < 100, `${zip} took ${ms}ms`);
  }
  const padded = await geocodePlace("501");
  assert.match(padded?.label ?? "", /Holtsville/);
  console.log(`zip index load ${loaded}ms, lookups after that under 100ms`);
});
