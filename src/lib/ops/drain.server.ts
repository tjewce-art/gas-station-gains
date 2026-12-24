/**
 * POST /api/research/drain — runs queued research for a bounded time (PERF-03,
 * owner Phase 1 review §5). For a scheduler or an external worker. Disabled
 * unless GSG_DRAIN_SECRET is set; callers send `Authorization: Bearer <secret>`.
 */
function sameSecret(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function drainResponse(request: Request): Promise<Response> {
  const secret = process.env.GSG_DRAIN_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (secret.length < 24 || !sameSecret(given, secret)) {
    return new Response(JSON.stringify({ ok: false }), { status: 404, headers: { "content-type": "application/json" } });
  }
  const raw = Number(process.env.GSG_DRAIN_BUDGET_MS ?? "25000");
  const budgetMs = Number.isFinite(raw) ? Math.min(Math.max(raw, 5000), 280_000) : 25_000;
  const { drainQueue } = await import("../food-store");
  const result = await drainQueue({ budgetMs });
  return new Response(JSON.stringify({ ok: true, ...result }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
