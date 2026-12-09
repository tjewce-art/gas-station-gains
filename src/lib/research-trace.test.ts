import assert from "node:assert/strict";
import test from "node:test";
import type { DiscoveredPlace } from "./discovery.ts";
import { researchPlace } from "./menu-intel.ts";
import { recentTraces } from "./research-trace.ts";

test("one research pass: the engine starts once; no duplicate website branch or search-engine branch (DEC-043, DEC-044)", async () => {
  const previous = process.env.XAI_API_KEY;
  delete process.env.XAI_API_KEY;
  const place: DiscoveredPlace = {
    id: "trace-deli",
    name: "Trace Deli",
    miles: 0.4,
    lane: "lunch",
    detail: "1 Main St, Islip, NY",
    lat: 40.73,
    lng: -73.22,
    website: "https://example.com/",
    kinds: ["restaurant"],
    foodService: "kitchen",
    mapsUrl: "https://maps.example",
  };
  const started = Date.now();
  await researchPlace(place);
  const elapsed = Date.now() - started;
  const trace = recentTraces().find((item) => item.id === "trace-deli");
  assert.ok(trace);
  const engine = trace.rows.filter((row) => row.branch === "engine" && row.event === "start");
  const staged = trace.rows.find((row) => row.branch === "staged" && row.event === "start");
  assert.ok(staged);
  assert.equal(engine.length, 1, "the site is researched once");
  assert.ok(engine[0].ms >= staged.ms);
  assert.equal(trace.rows.find((row) => row.branch === "website" || row.branch === "search"), undefined);
  const deep = trace.rows.find((row) => row.branch === "deep" && row.event === "start");
  assert.equal(deep, undefined);
  console.log(`parallel trace ${elapsed}ms`, trace.rows.map((row) => `${row.ms}ms ${row.branch} ${row.event}`).join(" | "));
  if (previous) process.env.XAI_API_KEY = previous;
});
