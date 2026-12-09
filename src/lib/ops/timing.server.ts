/**
 * POST /api/timing — collects real-device timing batches (navigator.sendBeacon).
 * GET  /api/timing/report — n, p50, p95, p99 per metric and category.
 * Owner Phase 1 review §3 and §6; register PERF-07, PERF-26.
 *
 * The collector stores only validated metric names, milliseconds and fixed tags
 * (src/lib/timing.ts). It stores no IP address, location or cookie; a one-way
 * client bucket limits each client (GSG_TIMING_PER_CLIENT_MIN, default 30
 * batches a minute) and one shared ceiling (GSG_TIMING_PER_MIN, default 600)
 * bounds writes across all servers. The report needs GSG_ADMIN_TOKEN.
 */
import { hitWindow } from "../durable-limits";
import { adminAllowed, clientBucket, notFound } from "./admin.server";
import { normalizeBatch, storeSamples, timingEnabled, timingReport } from "../timing";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const MAX_BODY = 8 * 1024;

function build() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  return sha ? sha.slice(0, 7) : "local";
}

export async function collectTiming(request: Request): Promise<Response> {
  if (!timingEnabled()) return new Response(null, { status: 204 });
  const text = await request.text().catch(() => "");
  if (text.length === 0 || text.length > MAX_BODY) return new Response(null, { status: 204 });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new Response(null, { status: 204 });
  }
  const samples = normalizeBatch(parsed);
  if (samples.length === 0) return new Response(null, { status: 204 });
  const raw = Number(process.env.GSG_TIMING_PER_MIN ?? "600");
  const perMinute = Number.isFinite(raw) && raw > 0 ? raw : 600;
  // Per-client ceiling (GSG_TIMING_PER_CLIENT_MIN, default 30 batches) and the shared one.
  const clientRaw = Number(process.env.GSG_TIMING_PER_CLIENT_MIN ?? "30");
  const perClient = Number.isFinite(clientRaw) && clientRaw > 0 ? clientRaw : 30;
  if (!(await hitWindow(`timing|c|${await clientBucket(request)}`, perClient))) return new Response(null, { status: 204 });
  if (!(await hitWindow("timing|all", perMinute))) return new Response(null, { status: 204 });
  try {
    await storeSamples(samples, build());
  } catch {
    // Measurement must never affect the customer. Lost samples show as a smaller n.
  }
  return new Response(null, { status: 204 });
}

export async function timingReportResponse(request: Request): Promise<Response> {
  // Access-controlled (OC-5): only with the owner's admin token.
  if (!(await adminAllowed(request))) return notFound();
  const url = new URL(request.url);
  try {
    const report = await timingReport({
      hours: Number(url.searchParams.get("hours") ?? "168"),
      build: url.searchParams.get("build") ?? undefined,
      device: url.searchParams.get("device") ?? undefined,
    });
    const body = {
      ...report,
      deployedBuild: build(),
      note: "Measured in customers' browsers. Report each figure with its n; small samples are not evidence.",
    };
    if (url.searchParams.get("format") === "text") {
      const lines = [
        `GSG timing report — since ${report.since} (${report.hours} h), build ${report.build}, deployed ${build()}`,
        "metric            cache kind        lane  device  outcome      n     p50     p95     p99     max",
        ...report.rows.map((r) =>
          [
            r.metric.padEnd(17),
            r.cache.padEnd(5),
            r.kind.padEnd(11),
            r.lane.padEnd(5),
            r.device.padEnd(7),
            r.outcome.padEnd(7),
            String(r.n).padStart(6),
            String(r.p50).padStart(7),
            String(r.p95).padStart(7),
            String(r.p99).padStart(7),
            String(r.max).padStart(7),
          ].join(" "),
        ),
      ];
      return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }
    return new Response(JSON.stringify(body, null, 2), { headers: JSON_HEADERS });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, error: String((error as Error)?.message ?? error).slice(0, 120) }), { status: 503, headers: JSON_HEADERS });
  }
}
