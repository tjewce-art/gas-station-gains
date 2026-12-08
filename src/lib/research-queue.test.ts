/**
 * Durable research queue (TST-Q-01…08). PGLite fallback, same SQL as Neon.
 * Parallel claims across real connections are covered by TST-Q-09 in
 * postgres.integration.test.ts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { getSql } from "./db.ts";
import type { DiscoveredPlace } from "./discovery.ts";
import { claim, complete, enqueue, fail, status } from "./research-queue.ts";

function place(id: string, website?: string): DiscoveredPlace {
  return { id, name: id, miles: 1, lane: "lunch", detail: "", lat: 40, lng: -73, kinds: ["restaurant"], foodService: "kitchen", mapsUrl: "", website };
}

async function reset(env: Record<string, string> = {}) {
  for (const key of ["GSG_RESEARCH_SLOTS", "GSG_RESEARCH_MAX_QUEUED", "GSG_SOURCE_PER_MIN"]) delete process.env[key];
  Object.assign(process.env, env);
  const sql = await getSql();
  await sql.query("delete from gsg_research_queue");
  await sql.query("update gsg_worker_slot set lease_owner = null, lease_until = 'epoch'");
}

async function row(key: string) {
  const sql = await getSql();
  return (await sql.query<{ status: string; demand: number; priority: number; attempts: number; next_attempt_at: string }>("select * from gsg_research_queue where key = $1", [key]))[0];
}

test("TST-Q-01 one job per establishment however many customers ask", async () => {
  await reset();
  for (let i = 0; i < 100; i += 1) await enqueue("osm-node-1", place("osm-node-1"), "prefetch");
  const sql = await getSql();
  assert.equal(Number((await sql.query<{ n: number }>("select count(*)::int as n from gsg_research_queue"))[0].n), 1);
  const r = await row("osm-node-1");
  assert.equal(Number(r.demand), 100);
  assert.ok(Number(r.priority) > 100, "demand raises priority");
});

test("TST-Q-02 the global slot cap holds; freed slots are reused", async () => {
  await reset({ GSG_RESEARCH_SLOTS: "2" });
  for (const id of ["a", "b", "c", "d"]) await enqueue(`k-${id}`, place(`k-${id}`), "prefetch");
  const first = await claim("w1");
  const second = await claim("w2");
  const third = await claim("w3");
  assert.ok(first && second);
  assert.equal(third, null, "third worker gets no slot");
  await complete(first);
  assert.ok(await claim("w3"), "a freed slot is used again");
});

test("TST-Q-03 a dead worker's job is reclaimed when its lease expires (automatic recovery)", async () => {
  await reset();
  await enqueue("k-crash", place("k-crash"), "open");
  const job = await claim("w-dead");
  assert.ok(job);
  assert.equal(await status("k-crash"), "active");
  const sql = await getSql();
  await sql.query("update gsg_research_queue set lease_until = now() - interval '1 second' where key = 'k-crash'");
  await sql.query("update gsg_worker_slot set lease_until = now() - interval '1 second' where lease_owner = 'w-dead'");
  assert.equal(await status("k-crash"), "queued", "an expired lease is not reported as active");
  const again = await claim("w-new");
  assert.equal(again?.key, "k-crash");
  assert.equal(again?.attempts, 2);
  await complete(job); // the dead worker waking up late changes nothing
  assert.equal((await row("k-crash")).status, "running");
  await complete(again!);
  assert.equal(await status("k-crash"), "done");
});

test("TST-Q-04 failures back off, then stop after max attempts; cooldown before retry", async () => {
  await reset();
  await enqueue("k-fail", place("k-fail"), "open");
  const sql = await getSql();
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await sql.query("update gsg_research_queue set next_attempt_at = now() where key = 'k-fail'");
    const job = await claim("w");
    assert.ok(job, `attempt ${attempt} claimed`);
    await fail(job, new Error("site down"));
    const r = await row("k-fail");
    if (attempt < 4) {
      assert.equal(r.status, "queued");
      assert.ok(Date.parse(r.next_attempt_at) > Date.now(), "retry is scheduled later");
      assert.equal(await claim("w", "k-fail"), null, "not retried before its time");
    } else {
      assert.equal(r.status, "failed");
    }
  }
  assert.equal(await enqueue("k-fail", place("k-fail"), "open"), "failed", "no immediate retry inside the cooldown");
});

test("TST-Q-05 backpressure refuses low-priority work when the queue is full; customer opens are accepted", async () => {
  await reset({ GSG_RESEARCH_MAX_QUEUED: "3" });
  for (const id of ["1", "2", "3"]) assert.equal(await enqueue(`bp-${id}`, place(`bp-${id}`), "prefetch"), "queued");
  assert.equal(await enqueue("bp-4", place("bp-4"), "prefetch"), "backpressure");
  assert.equal(await enqueue("bp-5", place("bp-5"), "open"), "queued");
  assert.equal(await enqueue("bp-1", place("bp-1"), "prefetch"), "queued", "demand for an existing job is not refused");
});

test("TST-Q-06 a customer open is researched before prefetch and preload", async () => {
  await reset();
  await enqueue("pr-preload", place("pr-preload"), "preload");
  await enqueue("pr-prefetch", place("pr-prefetch"), "prefetch");
  await enqueue("pr-open", place("pr-open"), "open");
  assert.equal((await claim("w"))?.key, "pr-open");
  assert.equal((await claim("w2"))?.key, "pr-prefetch");
});

test("TST-Q-07 status says active only while a worker holds a live lease", async () => {
  await reset();
  assert.equal(await status("never"), "none");
  await enqueue("st", place("st"), "open");
  assert.equal(await status("st"), "queued");
  const job = await claim("w");
  assert.equal(await status("st"), "active");
  await fail(job!, "x");
  assert.equal(await status("st"), "queued", "retry scheduled: queued, not active");
});

test("TST-Q-08 a source over its per-minute limit is deferred without using an attempt", async () => {
  await reset({ GSG_SOURCE_PER_MIN: "1" });
  const host = `https://src-${Date.now()}.example/`;
  await enqueue("sr-1", place("sr-1", host), "open");
  await enqueue("sr-2", place("sr-2", host), "open");
  assert.ok(await claim("w1"));
  assert.equal(await claim("w2"), null, "second job on the same source waits");
  const r = await row("sr-2");
  assert.equal(r.status, "queued");
  assert.equal(Number(r.attempts), 0);
  assert.ok(Date.parse(r.next_attempt_at) > Date.now());
});
