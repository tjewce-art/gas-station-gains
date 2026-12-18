/**
 * Real-device timing collection and percentile report (TST-PERF-26a…d).
 * PGLite fallback; the same SQL runs on Neon.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { MAX_BATCH, normalizeBatch, storeSamples, timingReport } from "./timing.ts";

test("TST-PERF-26a untrusted batches keep only known metrics, sane numbers and fixed tags", () => {
  const out = normalizeBatch({
    s: [
      { metric: "first_useful_ms", ms: 1234.4, cache: "cold", kind: "chain", lane: "quick", device: "mobile" },
      { metric: "unknown_ms", ms: 5 },
      { metric: "complete_ms", ms: -1 },
      { metric: "complete_ms", ms: "NaN" },
      { metric: "complete_ms", ms: 700_000 },
      { metric: "complete_ms", ms: 900, cache: "<script>", lat: 40.1, lng: -73, place: "Joe's Diner", ip: "1.2.3.4" },
    ],
  });
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { metric: "first_useful_ms", ms: 1234, cache: "cold", kind: "chain", lane: "quick", device: "mobile", outcome: "ok" });
  assert.deepEqual(out[1], { metric: "complete_ms", ms: 900, cache: "na", kind: "na", lane: "na", device: "na", outcome: "ok" });
  assert.equal(Object.keys(out[1]).some((key) => ["lat", "lng", "place", "ip"].includes(key)), false, "no location or identity is kept");
});

test("TST-PERF-26b batches are capped and junk input yields nothing", () => {
  const many = Array.from({ length: 50 }, () => ({ metric: "filter_ms", ms: 10 }));
  assert.equal(normalizeBatch(many).length, MAX_BATCH);
  for (const junk of [null, 42, "x", {}, { s: "no" }, [[1, 2]]]) assert.deepEqual(normalizeBatch(junk), []);
});

test("TST-PERF-26c the report gives n, p50, p95 and p99 per metric and per category", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_timing");
  const samples = Array.from({ length: 100 }, (_, i) => ({ metric: "first_useful_ms", ms: (i + 1) * 10 }));
  await storeSamples(normalizeBatch(samples.slice(0, 20).map((s) => ({ ...s, cache: "warm", lane: "quick", device: "mobile" }))), "abc1234");
  for (let i = 20; i < 100; i += 20) {
    await storeSamples(normalizeBatch(samples.slice(i, i + 20).map((s) => ({ ...s, cache: "cold", lane: "lunch", device: "mobile" }))), "abc1234");
  }
  const report = await timingReport({ hours: 1 });
  const all = report.rows.find((r) => r.metric === "first_useful_ms" && r.cache === "all");
  assert.ok(all);
  assert.equal(all.n, 100);
  // Continuous percentiles over 10, 20 … 1000 ms: 505, 950.5, 990.1 (rounded to whole ms).
  assert.equal(all.p50, 505);
  assert.ok(Math.abs(all.p95 - 950.5) <= 0.5, `p95 ${all.p95}`);
  assert.equal(all.p99, 990);
  assert.equal(all.max, 1000);
  const warm = report.rows.find((r) => r.metric === "first_useful_ms" && r.cache === "warm");
  assert.equal(warm?.n, 20);
  assert.equal(warm?.lane, "quick");
  const cold = report.rows.find((r) => r.metric === "first_useful_ms" && r.cache === "cold");
  assert.equal(cold?.n, 80);
});

test("TST-PERF-26d the report filters by build and device", async () => {
  const sql = await getSql();
  await sql.query("delete from gsg_timing");
  await storeSamples(normalizeBatch([{ metric: "complete_ms", ms: 100, device: "mobile" }]), "aaaaaaa");
  await storeSamples(normalizeBatch([{ metric: "complete_ms", ms: 200, device: "synthetic" }]), "bbbbbbb");
  const byBuild = await timingReport({ hours: 1, build: "aaaaaaa" });
  assert.equal(byBuild.rows.find((r) => r.cache === "all")?.n, 1);
  const real = await timingReport({ hours: 1, device: "mobile" });
  assert.equal(real.rows.find((r) => r.cache === "all")?.p50, 100);
  const none = await timingReport({ hours: 1, build: "zzzzzzz" });
  assert.equal(none.rows.length, 0);
});
