/**
 * Durable, cross-instance limits (register SEC-04, FIN-03, FIN-07).
 *
 * - Rate limits: fixed one-minute windows counted in Postgres, so every server
 *   instance sees the same count. Used for actions that cause outbound work
 *   (search, town lookup, preload, research start), never for saved-menu reads,
 *   which must stay fast (OC-2).
 * - Paid spend: each paid call reserves its estimated cost against the daily
 *   cap **before** the call, in one atomic statement. Two instances can never
 *   both spend the last dollar.
 * - Paid calls require a durable database (Neon). On the in-memory PGLite
 *   fallback each instance would have its own budget, so paid calls are refused.
 *
 * Failure policy: if the database cannot be reached, rate limits fail open (the
 * per-instance token buckets in rate-limit.ts still apply) and paid reservations
 * fail closed (no paid call).
 */
import { dbSource, getSql } from "./db.ts";

export type SharedLimit = { perMinute: number };

function envNumber(name: string, fallback: number, min = 0) {
  const raw = Number(typeof process !== "undefined" ? process.env[name] : undefined);
  return Number.isFinite(raw) && raw >= min ? raw : fallback;
}

/** Per-client limits shared by all instances. Per-instance buckets are stricter in bursts. */
export function sharedLimits(): Record<string, SharedLimit> {
  return {
    search: { perMinute: envNumber("GSG_SHARED_SEARCH_PER_MIN", 30, 1) },
    town: { perMinute: envNumber("GSG_SHARED_TOWN_PER_MIN", 30, 1) },
    preload: { perMinute: envNumber("GSG_SHARED_PRELOAD_PER_MIN", 10, 1) },
    research: { perMinute: envNumber("GSG_SHARED_RESEARCH_PER_MIN", 60, 1) },
  };
}

/** Research starts per minute across all customers and instances. */
export function globalResearchPerMinute() {
  return envNumber("GSG_GLOBAL_RESEARCH_PER_MIN", 600, 1);
}

/** Overall daily cap for every paid provider together (estimated USD). */
export function dailyBudgetUsd() {
  const value = envNumber("GSG_DAILY_RESEARCH_BUDGET_USD", 10, 0);
  return value > 0 ? value : 10;
}

export function dayKey(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

export function isDurableStore(source: string = dbSource) {
  return source === "neon";
}

let lastCleanup = 0;

/**
 * Counts one hit for `bucket` in the current minute and reports whether it is
 * within `perMinute`. Returns true when the database is unavailable (fail open).
 */
export async function hitWindow(bucket: string, perMinute: number, now = Date.now()): Promise<boolean> {
  const window = Math.floor(now / 60_000);
  try {
    const sql = await getSql();
    const rows = await sql.query<{ hits: number }>(
      `insert into gsg_rate_window (bucket, window_start, hits) values ($1, $2, 1)
       on conflict (bucket, window_start) do update set hits = gsg_rate_window.hits + 1
       returning hits`,
      [bucket.slice(0, 160), window],
    );
    if (now - lastCleanup > 10 * 60_000) {
      lastCleanup = now;
      await sql.query("delete from gsg_rate_window where window_start < $1", [window - 60]);
    }
    return Number(rows[0]?.hits ?? 0) <= perMinute;
  } catch {
    return true;
  }
}

/** Shared per-client limit for an action. Unknown actions are not limited here. */
export async function takeShared(clientKey: string, action: string, now = Date.now(), limits = sharedLimits()) {
  const limit = limits[action];
  if (!limit) return true;
  return hitWindow(`${action}|${clientKey}`, limit.perMinute, now);
}

export type PaidCall = {
  provider: string;
  /** Estimated cost of this call in USD (an estimate until bills are reconciled). */
  usd: number;
  /** Optional cap on this provider's calls per day (e.g. GSG_AI_DAILY_CALLS). */
  maxCallsPerDay?: number;
  /** Overall daily cap; defaults to GSG_DAILY_RESEARCH_BUDGET_USD. */
  capUsd?: number;
  /** Tests on PGLite set false; production always requires a durable store. */
  requireDurable?: boolean;
  now?: number;
};

export type Reservation = { ok: true } | { ok: false; reason: "not_durable" | "provider_cap" | "daily_cap" | "unavailable" | "invalid" };

/**
 * Reserves one paid call before it is made. Atomic per row: the conditional
 * upsert only succeeds while the cap still has room.
 */
export async function reservePaidCall(call: PaidCall): Promise<Reservation> {
  const usd = Number(call.usd);
  const cap = call.capUsd ?? dailyBudgetUsd();
  if (!(usd >= 0) || !Number.isFinite(usd) || !(cap > 0)) return { ok: false, reason: "invalid" };
  if ((call.requireDurable ?? true) && !isDurableStore()) return { ok: false, reason: "not_durable" };
  if (call.maxCallsPerDay !== undefined && !(call.maxCallsPerDay >= 1)) return { ok: false, reason: "provider_cap" };
  if (usd > cap) return { ok: false, reason: "daily_cap" };
  const day = dayKey(call.now);
  const provider = call.provider.slice(0, 64);
  const maxCalls = call.maxCallsPerDay ?? 2_147_483_647;
  try {
    const sql = await getSql();
    const perProvider = await sql.query<{ calls: number }>(
      `insert into gsg_provider_spend (day, provider, calls, estimated_usd) values ($1, $2, 1, $3)
       on conflict (day, provider) do update
         set calls = gsg_provider_spend.calls + 1, estimated_usd = gsg_provider_spend.estimated_usd + $3
         where gsg_provider_spend.calls + 1 <= $4
       returning calls`,
      [day, provider, usd, maxCalls],
    );
    if (!perProvider.length) return { ok: false, reason: "provider_cap" };
    const total = await sql.query<{ calls: number }>(
      `insert into gsg_spend_day (day, calls, estimated_usd) values ($1, 1, $2)
       on conflict (day) do update
         set calls = gsg_spend_day.calls + 1, estimated_usd = gsg_spend_day.estimated_usd + $2
         where gsg_spend_day.estimated_usd + $2 <= $3
       returning calls`,
      [day, usd, cap],
    );
    // The provider row was counted first; a refused total leaves it one call
    // high, which only makes later calls more conservative.
    if (!total.length) return { ok: false, reason: "daily_cap" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Estimated spend so far today across all paid providers. */
export async function spentToday(now = Date.now()) {
  try {
    const sql = await getSql();
    const rows = await sql.query<{ estimated_usd: number }>("select estimated_usd from gsg_spend_day where day = $1", [dayKey(now)]);
    return Number(rows[0]?.estimated_usd ?? 0);
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** Per-provider snapshot for reports (FIN-08, BI-04). */
export async function spendReport(now = Date.now()) {
  const sql = await getSql();
  const providers = await sql.query<{ provider: string; calls: number; estimated_usd: number }>(
    "select provider, calls, estimated_usd from gsg_provider_spend where day = $1 order by provider",
    [dayKey(now)],
  );
  return {
    day: dayKey(now),
    durable: isDurableStore(),
    capUsd: dailyBudgetUsd(),
    spentUsd: await spentToday(now),
    label: "estimated" as const,
    providers: providers.map((row) => ({ provider: row.provider, calls: Number(row.calls), estimatedUsd: Number(row.estimated_usd) })),
  };
}
