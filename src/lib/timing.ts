/**
 * Real-device timing (PERF-07, PERF-20; owner Phase 1 review §3, §6).
 *
 * Browsers send small batches of timings; the server keeps only the metric, the
 * milliseconds and a few fixed category tags. No location, IP address, user id,
 * device id or place name is accepted or stored. Reports give n, p50, p95 and p99
 * per metric and category so the owner can read actual phone performance.
 *
 * Metrics (all measured in the browser, from the customer's point of view):
 * - discovery_ms     search start → nearby places listed
 * - first_useful_ms  search start → first location-confirmed meal recommendation on screen
 * - complete_ms      search start → every prefetched menu settled (found, empty or given up)
 * - menu_open_ms     tap a place not yet loaded in the browser → its meals on screen
 *                    (cache=cold when the server had to research it, warm when stored)
 * - menu_switch_ms   tap a place already loaded in the browser → its meals on screen
 * - filter_ms        change a goal or filter → list redrawn
 */
import { getSql } from "./db.ts";

export const METRICS = ["discovery_ms", "first_useful_ms", "complete_ms", "menu_open_ms", "menu_switch_ms", "filter_ms"] as const;
export type Metric = (typeof METRICS)[number];

const TAGS = {
  cache: ["warm", "cold", "na"],
  kind: ["chain", "independent", "mixed", "na"],
  lane: ["quick", "lunch", "na"],
  // "synthetic": scripted runs (scripts/measure/beta-timing.mjs), kept apart from real devices.
  device: ["mobile", "desktop", "synthetic", "na"],
  outcome: ["ok", "none", "timeout", "error"],
} as const;
type TagName = keyof typeof TAGS;
type TagValue<K extends TagName> = (typeof TAGS)[K][number];

export type TimingSample = {
  metric: Metric;
  ms: number;
  cache: TagValue<"cache">;
  kind: TagValue<"kind">;
  lane: TagValue<"lane">;
  device: TagValue<"device">;
  outcome: TagValue<"outcome">;
};

export const MAX_BATCH = 20;
export const MAX_MS = 600_000;

function tag<K extends TagName>(name: K, value: unknown): TagValue<K> {
  const allowed = TAGS[name] as readonly string[];
  return (typeof value === "string" && allowed.includes(value) ? value : name === "outcome" ? "ok" : "na") as TagValue<K>;
}

/** Validates an untrusted batch. Unknown metrics and bad numbers are dropped; unknown tags become "na". */
export function normalizeBatch(input: unknown): TimingSample[] {
  const list = Array.isArray(input)
    ? input
    : input && typeof input === "object" && Array.isArray((input as { s?: unknown }).s)
      ? (input as { s: unknown[] }).s
      : [];
  const out: TimingSample[] = [];
  for (const raw of list.slice(0, MAX_BATCH)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    if (typeof item.metric !== "string" || !(METRICS as readonly string[]).includes(item.metric)) continue;
    const ms = Number(item.ms);
    if (!Number.isFinite(ms) || ms < 0 || ms > MAX_MS) continue;
    out.push({
      metric: item.metric as Metric,
      ms: Math.round(ms),
      cache: tag("cache", item.cache),
      kind: tag("kind", item.kind),
      lane: tag("lane", item.lane),
      device: tag("device", item.device),
      outcome: tag("outcome", item.outcome),
    });
  }
  return out;
}

export function timingEnabled(env: Record<string, string | undefined> = process.env) {
  return env.GSG_TIMING !== "0";
}

export async function storeSamples(samples: TimingSample[], build: string) {
  if (samples.length === 0) return 0;
  const sql = await getSql();
  const values: unknown[] = [];
  const rows = samples.map((sample, i) => {
    const b = i * 8;
    values.push(sample.metric, sample.ms, sample.cache, sample.kind, sample.lane, sample.device, sample.outcome, build.slice(0, 40));
    return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`;
  });
  await sql.query(`insert into gsg_timing (metric, ms, cache, kind, lane, device, outcome, build) values ${rows.join(", ")}`, values);
  if (Math.random() < 0.02) {
    await sql.query("delete from gsg_timing where created_at < now() - interval '30 days'").catch(() => {});
  }
  return samples.length;
}

export type ReportRow = {
  metric: string;
  cache: string;
  kind: string;
  lane: string;
  device: string;
  outcome: string;
  n: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
};
export type ReportFilter = { hours?: number; build?: string; device?: string };

/** n, p50, p95, p99 per metric overall ("all") and per category combination. */
export async function timingReport(filter: ReportFilter = {}): Promise<{ since: string; hours: number; build: string; rows: ReportRow[] }> {
  const hours = Math.min(Math.max(Number(filter.hours) || 168, 1), 720);
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const where = ["created_at >= $1"];
  const params: unknown[] = [since];
  if (filter.build) {
    params.push(filter.build.slice(0, 40));
    where.push(`build = $${params.length}`);
  }
  if (filter.device && (TAGS.device as readonly string[]).includes(filter.device)) {
    params.push(filter.device);
    where.push(`device = $${params.length}`);
  }
  const sql = await getSql();
  const pct = `count(*)::int as n,
    round(percentile_cont(0.5) within group (order by ms))::int as p50,
    round(percentile_cont(0.95) within group (order by ms))::int as p95,
    round(percentile_cont(0.99) within group (order by ms))::int as p99,
    max(ms)::int as max`;
  const filterSql = where.join(" and ");
  const rows = await sql.query<ReportRow>(
    `select metric, 'all' as cache, 'all' as kind, 'all' as lane, 'all' as device, 'all' as outcome, ${pct}
       from gsg_timing where ${filterSql} group by metric
     union all
     select metric, cache, kind, lane, device, outcome, ${pct}
       from gsg_timing where ${filterSql} group by metric, cache, kind, lane, device, outcome
     order by 1, 2, 3, 4, 5, 6`,
    params,
  );
  return {
    since,
    hours,
    build: filter.build ?? "all",
    rows: rows.map((r) => ({ ...r, n: Number(r.n), p50: Number(r.p50), p95: Number(r.p95), p99: Number(r.p99), max: Number(r.max) })),
  };
}
