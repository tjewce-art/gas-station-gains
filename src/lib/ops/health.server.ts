/**
 * GET /api/health — deployment and isolation check for the owner and monitors
 * (owner Phase 1 review §6; register OPS-06, ENV-04). No secrets: the database
 * appears only as its source, policy reason, environment label and a short
 * one-way fingerprint (scripts/db-policy.mjs).
 */
export async function healthReport(): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const started = Date.now();
  const env = process.env;
  const { dbSource, dbRefusal, databasePolicyResult, getSql } = await import("../db.ts");
  const { databaseFingerprint } = await import("../../../scripts/db-policy.mjs");
  const { isDurableStore } = await import("../durable-limits.ts");
  const database: Record<string, unknown> = {
    source: dbSource,
    policy: databasePolicyResult.reason,
    refusal: dbRefusal,
    durable: false,
  };
  let ok = true;
  let queue: unknown = null;
  try {
    const sql = await getSql();
    await sql.query("select 1");
    database.ok = true;
    database.ms = Date.now() - started;
    // Live bindings: the first query may switch the source to PGLite and record why.
    const live = await import("../db.ts");
    database.source = live.dbSource;
    database.refusal = live.dbRefusal;
    database.durable = isDurableStore(String(database.source));
    if (database.source === "neon") {
      database.fingerprint = await databaseFingerprint(env.DATABASE_URL);
      const label = await sql
        .query<{ label: string; host_fingerprint: string | null }>("select label, host_fingerprint from gsg_environment limit 1")
        .catch(() => []);
      const row = label[0];
      // A Neon branch copied from production carries production's label row but
      // lives at another host (DEC-024): show it as a copy, not as production.
      database.label = !row
        ? "unlabelled"
        : row.label === "production" && row.host_fingerprint && row.host_fingerprint !== database.fingerprint
          ? "copy-of-production"
          : row.label;
    }
    const { queueSnapshot } = await import("../research-queue.ts");
    queue = await queueSnapshot().catch(() => null);
  } catch (error) {
    ok = false;
    database.ok = false;
    database.error = String((error as Error)?.message ?? error).slice(0, 120);
  }
  const body = {
    ok,
    service: "gas-station-gains",
    environment: databasePolicyResult.environment,
    commit: env.VERCEL_GIT_COMMIT_SHA ? env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : "unknown",
    branch: env.VERCEL_GIT_COMMIT_REF ?? "unknown",
    database,
    queue,
    paidDiscoveryApproved: env.GSG_PAID_DISCOVERY_APPROVED === "1",
    aiResearchEnabled: env.GSG_AI_RESEARCH_ENABLED === "1",
    checkedAt: new Date().toISOString(),
    ms: Date.now() - started,
  };
  return { ok, body };
}

export async function healthResponse(): Promise<Response> {
  const { ok, body } = await healthReport();
  return new Response(JSON.stringify(body, null, 2), {
    status: ok ? 200 : 503,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
