/**
 * Persisted research intelligence (OC-8 §3; DEC-037, migration 0013).
 *
 * Records every attempt's outcome per scope and URL, and a per-site summary
 * with when it is next due. Research loads the hints first, so a second store
 * of a chain or a revalidation goes straight to the source and method that
 * worked, and sites that refuse automated access are not re-hammered.
 */
import { getSql } from "../../db.ts";
import { siteKey } from "./discover.ts";
import type { IntelHint, SiteResearch } from "./pipeline.ts";

const DAY = 86_400_000;

export function scopeFor(input: { chainSlug?: string | null; site?: string | null }) {
  if (input.chainSlug)
    return `chain:${input.chainSlug
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "-")
      .slice(0, 120)}`;
  if (input.site) return `site:${siteKey(new URL(input.site).hostname)}`;
  throw new Error("scope needs a chain or a site");
}

/** When a site should be researched again, by how the last attempt ended. */
export function nextCheckDelay(r: Pick<SiteResearch, "failure" | "stages">) {
  if (r.stages.validated) return r.stages.nutritionPublished ? 7 * DAY : 3 * DAY;
  if (r.failure === "blocked" || r.failure === "robots_disallowed") return 14 * DAY;
  if (r.failure === "unreachable") return 1 * DAY;
  return 3 * DAY;
}

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function loadIntel(scope: string, limit = 8): Promise<IntelHint[]> {
  const sql = await getSql();
  const rows = await sql.query<{
    url: string;
    kind: IntelHint["kind"];
    successes: number;
    failures: number;
    method: string | null;
  }>(
    `select url, kind, successes, failures, method from gsg_source_intel
      where scope = $1 and successes > 0 order by successes - failures desc, last_success_at desc nulls last limit $2`,
    [scope, limit],
  );
  return rows.map((r) => ({
    url: r.url,
    kind: r.kind,
    successes: Number(r.successes),
    failures: Number(r.failures),
    method: r.method,
  }));
}

export async function siteStatus(scope: string) {
  const sql = await getSql();
  const rows = await sql.query<{
    failure: string | null;
    next_check_after: string;
    best_url: string | null;
    items: number;
    checked_at: string;
  }>(
    "select failure, next_check_after, best_url, items, checked_at from gsg_site_research where scope = $1",
    [scope],
  );
  return rows[0] ?? null;
}

/** Store what one research run learned. Never stores page text. */
export async function recordResearch(scope: string, r: SiteResearch, now = Date.now()) {
  const sql = await getSql();
  const names = r.items
    .map((i) => i.name.toLowerCase())
    .sort()
    .join("\n");
  const fingerprint = names ? await sha256Hex(names) : null;
  for (const a of r.attempts) {
    const url = a.finalUrl ?? a.url;
    if (!/^https?:\/\//i.test(url) || a.outcome === "robots") continue;
    const ok = a.outcome === "success" || a.outcome === "partial";
    const structure =
      Object.entries(a.methods)
        .filter(([, n]) => (n ?? 0) > 0)
        .map(([m, n]) => `${m}:${n}`)
        .join(",") || null;
    await sql.query(
      `insert into gsg_source_intel (scope, url, kind, method, structure, fingerprint, successes, failures, last_outcome, last_failure, items, with_nutrition, avg_ms, engine, last_checked_at, last_success_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       on conflict (scope, url) do update set
         kind = excluded.kind,
         method = coalesce(excluded.method, gsg_source_intel.method),
         structure = coalesce(excluded.structure, gsg_source_intel.structure),
         fingerprint = coalesce(excluded.fingerprint, gsg_source_intel.fingerprint),
         successes = gsg_source_intel.successes + excluded.successes,
         failures = gsg_source_intel.failures + excluded.failures,
         last_outcome = excluded.last_outcome,
         last_failure = excluded.last_failure,
         items = case when excluded.successes > 0 then excluded.items else gsg_source_intel.items end,
         with_nutrition = case when excluded.successes > 0 then excluded.with_nutrition else gsg_source_intel.with_nutrition end,
         avg_ms = case when gsg_source_intel.avg_ms is null then excluded.avg_ms else (gsg_source_intel.avg_ms * 3 + coalesce(excluded.avg_ms, gsg_source_intel.avg_ms)) / 4 end,
         engine = excluded.engine,
         last_checked_at = excluded.last_checked_at,
         last_success_at = coalesce(excluded.last_success_at, gsg_source_intel.last_success_at)`,
      [
        scope,
        url,
        a.kind,
        a.bestMethod,
        structure,
        ok ? fingerprint : null,
        ok ? 1 : 0,
        ok ? 0 : 1,
        a.outcome,
        ok ? null : a.reason,
        a.valid,
        a.withNutrition,
        a.ms || null,
        r.engine,
        new Date(now).toISOString(),
        ok ? new Date(now).toISOString() : null,
      ],
    );
  }
  const best = r.attempts
    .filter((a) => a.valid > 0)
    .sort((a, b) => b.withNutrition - a.withNutrition || b.valid - a.valid)[0];
  await sql.query(
    `insert into gsg_site_research (scope, site, failure, stages, best_method, best_url, items, with_nutrition, ms, attempts, engine, checked_at, next_check_after)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     on conflict (scope) do update set site = excluded.site, failure = excluded.failure, stages = excluded.stages, best_method = excluded.best_method,
       best_url = excluded.best_url, items = excluded.items, with_nutrition = excluded.with_nutrition, ms = excluded.ms, attempts = excluded.attempts,
       engine = excluded.engine, checked_at = excluded.checked_at, next_check_after = excluded.next_check_after`,
    [
      scope,
      r.site,
      r.failure,
      JSON.stringify(r.stages),
      r.bestMethod,
      best ? (best.finalUrl ?? best.url) : null,
      r.items.length,
      r.items.filter((i) => i.nutrition).length,
      r.ms,
      r.attempts.length,
      r.engine,
      new Date(now).toISOString(),
      new Date(now + nextCheckDelay(r)).toISOString(),
    ],
  );
}
