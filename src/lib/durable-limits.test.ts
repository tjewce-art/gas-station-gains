/**
 * Durable limits (TST-SEC-04a/b, TST-FIN-03a/c, TST-FIN-07b). Runs on the PGLite
 * fallback: the same SQL that runs on Neon, with one shared database standing in
 * for every server instance. Counts live in Postgres, not in process memory.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import { hitWindow, isDurableStore, reservePaidCall, spendReport, takeShared } from "./durable-limits.ts";

const T0 = Date.UTC(2031, 0, 15, 12, 0, 0);

test("TST-SEC-04a shared per-client limit is counted in the database and resets each minute", async () => {
  const limits = { search: { perMinute: 3 } };
  const results = [];
  for (let i = 0; i < 4; i += 1) results.push(await takeShared("client-a", "search", T0 + i * 1000, limits));
  assert.deepEqual(results, [true, true, true, false]);
  assert.equal(await takeShared("client-b", "search", T0, limits), true, "other clients are independent");
  assert.equal(await takeShared("client-a", "search", T0 + 60_000, limits), true, "next minute starts fresh");
  assert.equal(await takeShared("client-a", "menu", T0, limits), true, "saved-menu reads have no shared limit");
  const sql = await getSql();
  const rows = await sql.query<{ hits: number }>("select hits from gsg_rate_window where bucket = $1 and window_start = $2", ["search|client-a", Math.floor(T0 / 60_000)]);
  assert.equal(Number(rows[0]?.hits), 4, "count is held in Postgres, visible to every instance");
});

test("TST-SEC-04b global research-start window caps total research across clients", async () => {
  const allowed = [];
  for (let i = 0; i < 5; i += 1) allowed.push(await hitWindow("global|research-test", 2, T0 + 120_000));
  assert.deepEqual(allowed, [true, true, false, false, false]);
});

test("TST-FIN-03c paid calls are refused without a durable database", async () => {
  assert.equal(isDurableStore("pglite"), false);
  assert.equal(isDurableStore("neon"), true);
  const result = await reservePaidCall({ provider: "google-places", usd: 0.03, now: T0 });
  assert.deepEqual(result, { ok: false, reason: "not_durable" });
});

test("TST-FIN-03a concurrent reservations never exceed the daily cap", async () => {
  const now = Date.UTC(2031, 1, 1, 9, 0, 0);
  const attempts = await Promise.all(
    Array.from({ length: 10 }, () => reservePaidCall({ provider: "google-places", usd: 0.3, capUsd: 1, requireDurable: false, now })),
  );
  assert.equal(attempts.filter((a) => a.ok).length, 3);
  assert.ok(attempts.filter((a) => !a.ok).every((a) => !a.ok && a.reason === "daily_cap"));
  const report = await spendReport(now);
  assert.ok(report.spentUsd <= 1 + 1e-9, `spent ${report.spentUsd}`);
  assert.equal(report.label, "estimated");
  const next = await reservePaidCall({ provider: "google-places", usd: 0.3, capUsd: 1, requireDurable: false, now: now + 24 * 3600_000 });
  assert.equal(next.ok, true, "a new day has a new budget");
});

test("TST-FIN-07b a provider's daily call cap holds and a single call above the cap is refused", async () => {
  const now = Date.UTC(2031, 2, 1, 9, 0, 0);
  const call = { provider: "optional-ai", usd: 0.01, maxCallsPerDay: 2, capUsd: 5, requireDurable: false, now };
  const out = [await reservePaidCall(call), await reservePaidCall(call), await reservePaidCall(call)];
  assert.deepEqual(out.map((r) => r.ok), [true, true, false]);
  assert.deepEqual(out[2], { ok: false, reason: "provider_cap" });
  assert.deepEqual(await reservePaidCall({ ...call, provider: "x", usd: 6 }), { ok: false, reason: "daily_cap" });
  assert.deepEqual(await reservePaidCall({ ...call, provider: "y", maxCallsPerDay: 0 }), { ok: false, reason: "provider_cap" });
  assert.deepEqual(await reservePaidCall({ ...call, provider: "z", usd: Number.NaN }), { ok: false, reason: "invalid" });
});
