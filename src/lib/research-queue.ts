/**
 * Durable research queue (register PAR-04, INF-03, PERF-03, FIN-04; owner Phase 1
 * review §4 global coordination, §5 honest background research).
 *
 * - One row per research key (place id or `chain:<slug>`): ten thousand customers
 *   asking about one area create one job per establishment, not ten thousand.
 * - Jobs are claimed with `FOR UPDATE SKIP LOCKED` under a lease. A worker keeps
 *   its lease alive with heartbeats. If it dies (server restart, frozen function,
 *   crash) the lease expires and any other worker reclaims the job: automatic
 *   failure recovery. Repeated failures back off and stop after max attempts.
 * - Global concurrency: a job runs only while holding one of GSG_RESEARCH_SLOTS
 *   slot rows, so the cap holds across every server.
 * - Priority: a customer opening a place outranks prefetch, which outranks state
 *   preload; every new request for a queued job raises its priority (demand).
 * - Backpressure: when the queue is long, low-priority work is refused instead of
 *   queued; customer opens are always accepted.
 * - Per-source rate limits: a job whose source host is over its per-minute limit
 *   is deferred, without using an attempt.
 * - The place stored with a job is the server's own record (DIR-04), never
 *   client-supplied data.
 */
import { hitWindow } from "./durable-limits.ts";
import { getSql } from "./db.ts";
import type { DiscoveredPlace } from "./discovery.ts";

export type JobMode = "open" | "prefetch" | "preload";
export type QueueStatus = "active" | "queued" | "done" | "failed" | "none";
export type Job = { key: string; place: DiscoveredPlace; attempts: number; maxAttempts: number; slot: number; owner: string };

const BASE_PRIORITY: Record<JobMode, number> = { open: 1000, prefetch: 100, preload: 10 };

function envInt(name: string, fallback: number, min = 1) {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw >= min ? Math.floor(raw) : fallback;
}

export const queueSettings = () => ({
  slots: envInt("GSG_RESEARCH_SLOTS", 8),
  leaseSeconds: envInt("GSG_RESEARCH_LEASE_SECONDS", 45, 10),
  maxQueued: envInt("GSG_RESEARCH_MAX_QUEUED", 5000),
  sourcePerMinute: envInt("GSG_SOURCE_PER_MIN", 30),
  failedCooldownHours: envInt("GSG_RESEARCH_FAILED_COOLDOWN_H", 6),
});

export function workerId() {
  return `w-${process.pid}-${Math.random().toString(36).slice(2, 10)}`;
}

function sourceHost(place: DiscoveredPlace) {
  if (place.menuSlug) return "healthyfastfood.org";
  try {
    return place.website ? new URL(place.website).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

let slotsReady = 0;
async function ensureSlots(count: number) {
  if (slotsReady >= count) return;
  const sql = await getSql();
  await sql.query("insert into gsg_worker_slot (slot) select generate_series(1, $1::int) on conflict (slot) do nothing", [count]);
  slotsReady = count;
}

/**
 * Adds or re-prioritizes a job. Returns the job's status afterwards, or
 * "backpressure" when low-priority work was refused because the queue is full.
 */
export async function enqueue(key: string, place: DiscoveredPlace, mode: JobMode): Promise<QueueStatus | "backpressure"> {
  const settings = queueSettings();
  const sql = await getSql();
  const rows = await sql.query<{ status: string }>(
    `insert into gsg_research_queue (key, place_json, status, priority, source_host)
     select $1, $2, 'queued', $3, $4
     where $5 = 'open' or (select count(*) from gsg_research_queue where status = 'queued') < $6
     on conflict (key) do update set
       demand = gsg_research_queue.demand + 1,
       priority = greatest(gsg_research_queue.priority, excluded.priority) + 1,
       last_demand_at = now(),
       updated_at = now(),
       place_json = excluded.place_json,
       attempts = case when gsg_research_queue.status = 'done'
                         or (gsg_research_queue.status = 'failed' and gsg_research_queue.finished_at < now() - make_interval(hours => $7::int))
                       then 0 else gsg_research_queue.attempts end,
       next_attempt_at = case when gsg_research_queue.status in ('done', 'failed') then now() else gsg_research_queue.next_attempt_at end,
       status = case when gsg_research_queue.status = 'done'
                       or (gsg_research_queue.status = 'failed' and gsg_research_queue.finished_at < now() - make_interval(hours => $7::int))
                     then 'queued' else gsg_research_queue.status end
     returning status`,
    [key, JSON.stringify(place), BASE_PRIORITY[mode], sourceHost(place), mode, settings.maxQueued, settings.failedCooldownHours],
  );
  if (!rows.length) {
    const existing = await status(key);
    return existing === "none" ? "backpressure" : existing;
  }
  return status(key);
}

/** Honest status for customers: "active" only while a worker holds a live lease. */
export async function status(key: string): Promise<QueueStatus> {
  const sql = await getSql();
  const rows = await sql.query<{ status: string; live: boolean }>(
    "select status, lease_until > now() as live from gsg_research_queue where key = $1",
    [key],
  );
  const row = rows[0];
  if (!row) return "none";
  if (row.status === "running") return row.live ? "active" : "queued"; // expired lease: waiting to be reclaimed
  if (row.status === "queued") return "queued";
  return row.status === "done" ? "done" : "failed";
}

async function takeSlot(owner: string, settings: ReturnType<typeof queueSettings>): Promise<number | null> {
  await ensureSlots(settings.slots);
  const sql = await getSql();
  const rows = await sql.query<{ slot: number }>(
    `update gsg_worker_slot set lease_owner = $1, lease_until = now() + make_interval(secs => $2::int)
     where slot = (select slot from gsg_worker_slot where slot <= $3 and lease_until < now() order by slot limit 1 for update skip locked)
     returning slot`,
    [owner, settings.leaseSeconds, settings.slots],
  );
  return rows[0]?.slot ?? null;
}

async function releaseSlot(slot: number, owner: string) {
  const sql = await getSql();
  await sql.query("update gsg_worker_slot set lease_owner = null, lease_until = 'epoch' where slot = $1 and lease_owner = $2", [slot, owner]);
}

/**
 * Claims one ready job (or the named one) under a global slot. Returns null when
 * nothing is ready or every slot is busy.
 */
export async function claim(owner: string, onlyKey?: string): Promise<Job | null> {
  const settings = queueSettings();
  const slot = await takeSlot(owner, settings);
  if (slot == null) return null;
  const sql = await getSql();
  for (let tries = 0; tries < 3; tries += 1) {
    const rows = await sql.query<{ key: string; place_json: string; attempts: number; max_attempts: number; source_host: string | null }>(
      `update gsg_research_queue set status = 'running', lease_owner = $1, lease_until = now() + make_interval(secs => $2::int),
         slot = $3, attempts = attempts + 1, started_at = now(), updated_at = now()
       where key = (
         select key from gsg_research_queue
         where ((status = 'queued' and next_attempt_at <= now()) or (status = 'running' and lease_until < now()))
           and ($4::text is null or key = $4::text)
         order by priority desc, created_at
         limit 1 for update skip locked)
       returning key, place_json, attempts, max_attempts, source_host`,
      [owner, settings.leaseSeconds, slot, onlyKey ?? null],
    );
    const row = rows[0];
    if (!row) break;
    if (row.source_host && !(await hitWindow(`source|${row.source_host}`, settings.sourcePerMinute))) {
      // Source over its limit: defer without using an attempt, then try another job.
      await sql.query(
        `update gsg_research_queue set status = 'queued', attempts = attempts - 1, lease_owner = null, lease_until = 'epoch',
           next_attempt_at = now() + interval '60 seconds' where key = $1 and lease_owner = $2`,
        [row.key, owner],
      );
      if (onlyKey) break;
      continue;
    }
    return { key: row.key, place: JSON.parse(row.place_json) as DiscoveredPlace, attempts: row.attempts, maxAttempts: row.max_attempts, slot, owner };
  }
  await releaseSlot(slot, owner);
  return null;
}

/** Keeps the job and its slot leased while research runs. */
export async function heartbeat(job: Job) {
  const settings = queueSettings();
  const sql = await getSql();
  await sql.query(
    "update gsg_research_queue set lease_until = now() + make_interval(secs => $3::int), updated_at = now() where key = $1 and lease_owner = $2",
    [job.key, job.owner, settings.leaseSeconds],
  );
  await sql.query("update gsg_worker_slot set lease_until = now() + make_interval(secs => $3::int) where slot = $1 and lease_owner = $2", [
    job.slot,
    job.owner,
    settings.leaseSeconds,
  ]);
}

export async function complete(job: Job) {
  const sql = await getSql();
  await sql.query(
    "update gsg_research_queue set status = 'done', lease_owner = null, lease_until = now(), finished_at = now(), last_error = null, updated_at = now() where key = $1 and lease_owner = $2",
    [job.key, job.owner],
  );
  await releaseSlot(job.slot, job.owner);
}

/** Retry with exponential backoff (30 s, 60 s, 120 s, … max 1 h); final failure after max attempts. */
export async function fail(job: Job, error: unknown) {
  const sql = await getSql();
  await sql.query(
    `update gsg_research_queue set
       status = case when attempts >= max_attempts then 'failed' else 'queued' end,
       next_attempt_at = now() + make_interval(secs => least(3600, 30 * power(2, greatest(attempts - 1, 0)))::int),
       finished_at = case when attempts >= max_attempts then now() else finished_at end,
       last_error = $3, lease_owner = null, lease_until = now(), updated_at = now()
     where key = $1 and lease_owner = $2`,
    [job.key, job.owner, String((error as Error)?.message ?? error).slice(0, 300)],
  );
  await releaseSlot(job.slot, job.owner);
}

/** Queue depth and work in progress, for health checks and backpressure reporting. */
export async function queueSnapshot() {
  const sql = await getSql();
  const rows = await sql.query<{ status: string; n: number }>("select status, count(*)::int as n from gsg_research_queue group by status");
  const busy = await sql.query<{ n: number }>("select count(*)::int as n from gsg_worker_slot where lease_until > now() and slot <= $1", [queueSettings().slots]);
  const counts = Object.fromEntries(rows.map((row) => [row.status, Number(row.n)]));
  return { queued: counts.queued ?? 0, running: counts.running ?? 0, done: counts.done ?? 0, failed: counts.failed ?? 0, busySlots: Number(busy[0]?.n ?? 0), slots: queueSettings().slots };
}
