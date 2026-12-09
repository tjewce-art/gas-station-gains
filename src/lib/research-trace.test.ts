import assert from "node:assert/strict";
import test from "node:test";
import type { DiscoveredPlace } from "./discovery.ts";
import { researchPlace } from "./menu-intel.ts";
import { recentTraces } from "./research-trace.ts";

test("website and engine branches start together, before either one finishes; no search-engine branch (DEC-043)", async () => {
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
  // The website branch and the engine branch start in the same tick (staged research).
  const website = trace.rows.find((row) => row.branch === "website" && row.event === "start");
  const engine = trace.rows.find((row) => row.branch === "engine" && row.event === "start");
  const staged = trace.rows.find((row) => row.branch === "staged" && row.event === "start");
  assert.ok(website && engine && staged);
  assert.ok(Math.abs(website.ms - engine.ms) <= 5, `starts ${website.ms} vs ${engine.ms}`);
  assert.equal(trace.rows.find((row) => row.branch === "search"), undefined, "no search-engine scraping");
  assert.ok(website.ms >= staged.ms);
  const deep = trace.rows.find((row) => row.branch === "deep" && row.event === "start");
  assert.equal(deep, undefined);
  console.log(`parallel trace ${elapsed}ms`, trace.rows.map((row) => `${row.ms}ms ${row.branch} ${row.event}`).join(" | "));
  if (previous) process.env.XAI_API_KEY = previous;
});
