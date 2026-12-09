/**
 * Beta feedback and owner/admin endpoints (OC-7 §13, §14, §20; DEC-035).
 *
 *   POST /api/feedback           — anyone using the beta; stored for moderation only.
 *   GET  /api/admin/feedback     — admin token; recent reports.
 *   GET  /api/admin/review       — admin token; open chain evidence review items.
 *   GET  /api/admin/benchmark    — admin token; runs the real-world chain benchmark
 *                                  (?chains=a,b or ?offset=0&limit=6) or the independent
 *                                  benchmark (?kind=independent&lat=..&lng=..&n=5).
 */
import { hitWindow } from "../durable-limits";
import { getSql } from "../db";
import { adminAllowed, clientBucket, notFound } from "./admin.server";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const KINDS = new Set(["unavailable_item", "wrong_price", "wrong_nutrition", "wrong_place_info", "wrong_hours", "missing_item", "wrong_location", "closed", "app_problem", "other"]);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function clip(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const printable = [...value].map((ch) => (ch.charCodeAt(0) < 32 ? " " : ch)).join("");
  return printable.trim().slice(0, max) || null;
}

/** A customer report: never changes served data by itself (moderated signal). */
export async function feedbackResponse(request: Request) {
  const text = await request.text().catch(() => "");
  if (!text || text.length > 4096) return json({ ok: false }, 400);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return json({ ok: false }, 400);
  }
  const kind = typeof body.kind === "string" && KINDS.has(body.kind) ? body.kind : null;
  if (!kind) return json({ ok: false }, 400);
  const bucket = await clientBucket(request);
  if (!(await hitWindow(`feedback|${bucket}`, 10)) || !(await hitWindow("feedback|all", 300))) return json({ ok: false, error: "Too many reports. Try again in a minute." }, 429);
  const sql = await getSql();
  await sql.query(
    "insert into gsg_feedback (kind, place_id, place_name, item_title, message, build, client_bucket) values ($1, $2, $3, $4, $5, $6, $7)",
    [kind, clip(body.placeId, 200), clip(body.placeName, 200), clip(body.itemTitle, 200), clip(body.message, 1000), process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local", bucket],
  );
  return json({ ok: true });
}

export async function adminFeedbackResponse(request: Request) {
  if (!adminAllowed(request)) return notFound();
  const sql = await getSql();
  const rows = await sql.query("select id, kind, place_id, place_name, item_title, message, build, status, created_at from gsg_feedback order by created_at desc limit 200");
  return json({ ok: true, reports: rows });
}

export async function adminReviewResponse(request: Request) {
  if (!adminAllowed(request)) return notFound();
  const { listReview } = await import("../chain-store");
  return json({ ok: true, open: await listReview("open", 200) });
}

export async function adminBenchmarkResponse(request: Request) {
  if (!adminAllowed(request)) return notFound();
  const url = new URL(request.url);
  const runId = url.searchParams.get("run") ?? new Date().toISOString().slice(0, 16);
  const build = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
  const sql = await getSql();
  const store = async (subject: string, kind: "chain" | "independent", result: unknown) =>
    sql.query(
      `insert into gsg_benchmark (run_id, subject, kind, result_json, build) values ($1, $2, $3, $4, $5)
       on conflict (run_id, subject) do update set result_json = excluded.result_json, measured_at = now(), build = excluded.build`,
      [runId, subject, kind, JSON.stringify(result), build],
    );

  if (url.searchParams.get("kind") === "independent") {
    const lat = Number(url.searchParams.get("lat"));
    const lng = Number(url.searchParams.get("lng"));
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return json({ ok: false, error: "lat and lng required" }, 400);
    const n = Math.min(Math.max(Number(url.searchParams.get("n") ?? "5"), 1), 8);
    const { discover } = await import("../discovery");
    const { researchPlace } = await import("../menu-intel");
    const { franchiseKey } = await import("../chains");
    const found = await discover(lat, lng);
    const picks = found.places.filter((p) => !p.menuSlug && !franchiseKey(p.name) && p.foodService === "kitchen").slice(0, n);
    const results = [];
    for (const place of picks) {
      const started = Date.now();
      const research = await researchPlace(place).catch((e) => ({ evidence: "INSUFFICIENT", orders: [], note: String(e).slice(0, 120) }));
      const result = {
        place: place.name,
        hasWebsite: Boolean(place.website),
        ms: Date.now() - started,
        evidence: research.evidence,
        items: research.orders.length,
        published: research.orders.filter((o) => o.nutritionStatus === "published").length,
        priced: research.orders.filter((o) => o.price != null).length,
        sources: [...new Set(research.orders.map((o) => o.sourceUrl).filter(Boolean))].slice(0, 3),
      };
      results.push(result);
      await store(`independent:${place.id}`, "independent", result);
    }
    return json({ ok: true, run: runId, build, provider: found.provider, discovered: found.places.length, results });
  }

  const { BENCHMARK_CHAINS, probeChain, summarize } = await import("../research/benchmark");
  const { safeFetch } = await import("../safe-fetch");
  const listed = url.searchParams.get("chains");
  const offset = Math.max(Number(url.searchParams.get("offset") ?? "0"), 0);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? "6"), 1), 10);
  const chains = listed ? listed.split(",").map((c) => c.trim()).filter(Boolean).slice(0, 10) : BENCHMARK_CHAINS.slice(offset, offset + limit);
  const fetcher = async (target: string) => {
    const started = Date.now();
    try {
      const res = await safeFetch(target, { timeoutMs: 10_000 });
      return { url: res.url, status: res.status, text: res.text, contentType: res.contentType, ms: Date.now() - started };
    } catch (error) {
      const code = (error as { code?: string }).code ?? "network";
      return { url: target, status: code === "timeout" ? 599 : 598, text: "", ms: Date.now() - started };
    }
  };
  const results = await Promise.all(chains.map((slug) => probeChain(slug, fetcher)));
  for (const r of results) await store(`chain:${r.chain}`, "chain", r);
  return json({ ok: true, run: runId, build, next: listed ? null : offset + limit < BENCHMARK_CHAINS.length ? offset + limit : null, summary: summarize(results), results });
}
