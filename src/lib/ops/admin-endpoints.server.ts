/**
 * Beta feedback and owner/admin endpoints (OC-7 §13, §14, §20; DEC-035, DEC-036).
 *
 *   POST /api/feedback          — anyone using the beta; stored for moderation only.
 *   GET  /api/admin/status      — admin; readiness checks (isolation, migrations, services).
 *   GET  /api/admin/feedback    — admin; recent reports.
 *   GET  /api/admin/review      — admin; open chain evidence review items.
 *   GET  /api/admin/benchmark   — admin; past runs, or one run's results (?run=).
 *   POST /api/admin/benchmark   — admin; runs the next batch of a benchmark run and
 *                                 saves it. The dashboard repeats this until the run
 *                                 is complete, so nobody opens URLs or copies JSON.
 * Admin = Bearer token (scripts) or the /admin session cookie. Never a URL key.
 */
import { hitWindow } from "../durable-limits";
import { getSql } from "../db";
import { adminAllowed, adminMayChange, clientBucket, notFound } from "./admin.server";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};
const KINDS = new Set([
  "unavailable_item",
  "wrong_price",
  "wrong_nutrition",
  "wrong_place_info",
  "wrong_hours",
  "missing_item",
  "wrong_location",
  "closed",
  "app_problem",
  "other",
]);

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
  if (!(await hitWindow(`feedback|${bucket}`, 10)) || !(await hitWindow("feedback|all", 300)))
    return json({ ok: false, error: "Too many reports. Try again in a minute." }, 429);
  const sql = await getSql();
  await sql.query(
    "insert into gsg_feedback (kind, place_id, place_name, item_title, message, build, client_bucket) values ($1, $2, $3, $4, $5, $6, $7)",
    [
      kind,
      clip(body.placeId, 200),
      clip(body.placeName, 200),
      clip(body.itemTitle, 200),
      clip(body.message, 1000),
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
      bucket,
    ],
  );
  // DEC-040: "not sold here" hides the item at this location for a while and asks for a re-check.
  if (
    kind === "unavailable_item" &&
    typeof body.placeId === "string" &&
    typeof body.itemTitle === "string"
  ) {
    const { reportUnavailable } = await import("../item-suppression");
    await reportUnavailable(body.placeId.slice(0, 200), body.itemTitle.slice(0, 200), bucket).catch(
      () => undefined,
    );
  }
  return json({ ok: true });
}

export async function adminFeedbackResponse(request: Request) {
  if (!(await adminAllowed(request))) return notFound();
  const sql = await getSql();
  const rows = await sql.query(
    "select id, kind, place_id, place_name, item_title, message, build, status, created_at from gsg_feedback order by created_at desc limit 200",
  );
  return json({ ok: true, reports: rows });
}

export async function adminReviewResponse(request: Request) {
  if (!(await adminAllowed(request))) return notFound();
  const { listReview } = await import("../chain-store");
  return json({ ok: true, open: await listReview("open", 200) });
}

/** Detected chains with their five stages (DEC-051, DEC-052), plus the latest pilot run's results. */
export async function adminCoverageResponse(request: Request) {
  if (!(await adminAllowed(request))) return notFound();
  const { chainCoverage } = await import("../chain-registry");
  const pilot = await pilotRun(new URL(request.url).searchParams.get("run"));
  return json({ ok: true, ...(await chainCoverage(300)), pilot });
}

const PILOT_RUN = /^pilot-\d{12}-[0-9a-f]{4}$/;
const PILOT_DEADLINE_MS = 52_000;

async function pilotRun(requested: string | null) {
  const sql = await getSql();
  const run =
    requested && PILOT_RUN.test(requested)
      ? requested
      : (
          await sql.query<{ run_id: string }>(
            "select run_id from gsg_benchmark where kind = 'pilot' order by measured_at desc limit 1",
          )
        )[0]?.run_id;
  if (!run) return null;
  const rows = await sql.query<{ subject: string; result_json: unknown; build: string }>(
    "select subject, result_json, build from gsg_benchmark where run_id = $1 order by measured_at",
    [run],
  );
  const results = rows.map((r) => ({
    subject: r.subject,
    build: r.build,
    result: parseResult(r.result_json) as Record<string, any>,
  }));
  const { summarizePilot, PILOT_CHAINS } = await import("./chain-pilot.server");
  return {
    run,
    steps: PILOT_CHAINS.length * 2 + 1,
    done: results.length,
    summary: summarizePilot(results),
    results,
  };
}

/**
 * POST /api/admin/coverage. {action: "rebuild"} rebuilds the chain registry from the directory now.
 * {action: "pilot", run?} runs the next pilot step and saves it; the /admin page repeats the call
 * until the run is complete (one chain step per request keeps each within the function limit).
 */
export async function adminCoverageRunResponse(request: Request) {
  if (!(await adminMayChange(request))) return notFound();
  const body = (await request.json().catch(() => ({}))) as { action?: string; run?: string };
  if (body.action === "rebuild") {
    const { rebuildChainRegistry } = await import("../chain-registry");
    return json({ ok: true, rebuild: await rebuildChainRegistry() });
  }
  if (body.action !== "pilot") return json({ ok: false, error: "bad request" }, 400);
  const { PILOT_CHAINS, pilotStep } = await import("./chain-pilot.server");
  const run =
    typeof body.run === "string" && PILOT_RUN.test(body.run)
      ? body.run
      : `pilot-${new Date().toISOString().replace(/\D/g, "").slice(0, 12)}-${Math.floor(Math.random() * 0x10000)
          .toString(16)
          .padStart(4, "0")}`;
  const done = new Set(await storedSubjects(run));
  // A new run first rebuilds the chain list, so every pilot chain is registered under today's rules.
  if (done.size === 0) {
    const { rebuildChainRegistry } = await import("../chain-registry");
    await storeResult(run, "registry:rebuild", "pilot", await rebuildChainRegistry());
    return json({ ok: true, run, finished: false, done: 1, subject: "registry:rebuild" });
  }
  const next = PILOT_CHAINS.flatMap((name) =>
    (["before", "after"] as const).map((phase) => ({ name, phase, subject: `${name}:${phase}` })),
  ).find((s) => !done.has(s.subject));
  if (!next) return json({ ok: true, run, finished: true, done: done.size });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<Record<string, unknown>>(
    (resolve) => (timer = setTimeout(() => resolve({ name: next.name, status: "deadline" }), PILOT_DEADLINE_MS)),
  );
  const result = await Promise.race([
    pilotStep(next.name, next.phase).catch((e: unknown) => ({
      name: next.name,
      status: "error",
      error: String((e as Error)?.message ?? e).slice(0, 200),
    })),
    deadline,
  ]);
  clearTimeout(timer);
  await storeResult(run, next.subject, "pilot", result);
  return json({ ok: true, run, finished: false, done: done.size + 1, subject: next.subject, result });
}

const build = () => process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";

/** Readiness checks, also written to the deployment log as one line (no secrets). */
export async function selfCheck() {
  const { healthReport } = await import("./health.server");
  const { betaChecks, overall } = await import("./beta-checks");
  const { expectedMigrationNames } = await import("../db");
  const { body } = await healthReport();
  const expected = await expectedMigrationNames();
  let applied: string[] = [];
  try {
    const sql = await getSql();
    applied = (await sql.query<{ name: string }>("select name from _migrations")).map(
      (r) => r.name,
    );
  } catch {
    applied = [];
  }
  const checks = betaChecks({
    environment: String(body.environment),
    database: body.database as Record<string, unknown>,
    migrations: { expected, applied },
    paidDiscoveryApproved: body.paidDiscoveryApproved === true,
    aiResearchEnabled: body.aiResearchEnabled === true,
  });
  const result = {
    overall: overall(checks),
    checks,
    health: body,
    migrations: { expected: expected.length, applied: applied.length },
  };
  console.log(
    "[gsg-selfcheck]",
    JSON.stringify({
      build: build(),
      env: body.environment,
      overall: result.overall,
      checks: Object.fromEntries(checks.map((c) => [c.id, c.state])),
      db: {
        source: (body.database as Record<string, unknown>).source,
        label: (body.database as Record<string, unknown>).label ?? null,
      },
    }),
  );
  return result;
}

export async function adminStatusResponse(request: Request) {
  if (!(await adminAllowed(request))) return notFound();
  const result = await selfCheck();
  const sql = await getSql().catch(() => null);
  const count = async (text: string) => {
    if (!sql) return null;
    const rows = await sql.query<{ n: string | number }>(text).catch(() => []);
    return rows[0] ? Number(rows[0].n) : null;
  };
  return json({
    ok: true,
    build: build(),
    ...result,
    counts: {
      feedbackNew: await count("select count(*) as n from gsg_feedback where status = 'new'"),
      reviewOpen: await count("select count(*) as n from gsg_review_item where status = 'open'"),
      benchmarkRuns: await count("select count(distinct run_id) as n from gsg_benchmark"),
    },
  });
}

const RUN_ID = /^(chains|independent|stores)-\d{12}-[0-9a-f]{4}$/;
const CHAIN_DEADLINE_MS = 40_000;
const ENGINE_BATCH = 4;
const INDEPENDENT_BATCH = 2;

async function storeResult(
  runId: string,
  subject: string,
  kind: "chain" | "independent" | "stores" | "pilot",
  result: unknown,
) {
  const sql = await getSql();
  await sql.query(
    `insert into gsg_benchmark (run_id, subject, kind, result_json, build) values ($1, $2, $3, $4, $5)
     on conflict (run_id, subject) do update set result_json = excluded.result_json, measured_at = now(), build = excluded.build`,
    [runId, subject, kind, JSON.stringify(result), build()],
  );
}

async function storedSubjects(runId: string) {
  const sql = await getSql();
  return (
    await sql.query<{ subject: string }>("select subject from gsg_benchmark where run_id = $1", [
      runId,
    ])
  ).map((r) => r.subject);
}

function parseResult(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

/** GET: list runs, or one run with its summary. */
export async function adminBenchmarkResponse(request: Request) {
  if (!(await adminAllowed(request))) return notFound();
  const sql = await getSql();
  const run = new URL(request.url).searchParams.get("run");
  if (run) {
    if (!RUN_ID.test(run)) return json({ ok: false, error: "unknown run" }, 400);
    const rows = await sql.query<{
      subject: string;
      kind: string;
      result_json: unknown;
      build: string;
      measured_at: string;
    }>(
      "select subject, kind, result_json, build, measured_at from gsg_benchmark where run_id = $1 order by subject",
      [run],
    );
    const results = rows.map((r) => ({
      subject: r.subject,
      kind: r.kind,
      build: r.build,
      measuredAt: r.measured_at,
      result: parseResult(r.result_json),
    }));
    const { summarize, summarizeEngine, BENCHMARK_CHAINS } = await import("../research/benchmark");
    const chains = results
      .filter((r) => r.kind === "chain")
      .map((r) => r.result as Record<string, unknown>);
    const engine =
      chains.length > 0 && chains.every((c) => c && typeof c === "object" && "stages" in c);
    const summary = !chains.length
      ? null
      : engine
        ? summarizeEngine(chains as never)
        : summarize(chains as never);
    return json({
      ok: true,
      run,
      results,
      summary,
      engine,
      total: run.startsWith("chains") ? BENCHMARK_CHAINS.length : null,
    });
  }
  const runs = await sql.query(
    `select run_id, kind, count(*)::int as subjects, min(measured_at) as started_at, max(measured_at) as finished_at, max(build) as build
       from gsg_benchmark group by run_id, kind order by max(measured_at) desc limit 30`,
  );
  return json({ ok: true, runs });
}

/** POST: run the next batch of a run (starting one when no run id is given). */
export async function adminBenchmarkRunResponse(request: Request) {
  if (!(await adminMayChange(request))) return notFound();
  const text = await request.text().catch(() => "");
  let body: Record<string, unknown> = {};
  try {
    body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    return json({ ok: false, error: "bad request" }, 400);
  }
  if (body.kind === "discovery" && body.probe) {
    const { probeMirrors } = await import("../discovery");
    return json({
      ok: true,
      probe: await probeMirrors(Number(body.lat) || 36.154, Number(body.lng) || -95.9928),
    });
  }
  if (body.kind === "site" && typeof body.name === "string") {
    // Why a recorded place's own site yields no items: page shapes only (no page text returned).
    // Only websites of places GSG itself discovered are read; never a URL from the request.
    const sql = await getSql();
    const rows = await sql.query<{ place_json: string }>(
      `select place_json from gsg_place where name = $1 and place_json is not null order by updated_at desc limit 1`,
      [String(body.name).slice(0, 120)],
    );
    const place = rows[0]
      ? (JSON.parse(rows[0].place_json) as import("../discovery").DiscoveredPlace)
      : null;
    if (!place?.website) return json({ ok: false, error: "no recorded place with a website" }, 404);
    const { safeFetch } = await import("../safe-fetch");
    const origin = new URL(place.website).origin;
    const pages = [];
    for (const url of [place.website, `${origin}/menu`]) {
      try {
        const res = await safeFetch(url, { timeoutMs: 8_000, maxBytes: 4_000_000 });
        const html = res.text;
        const visible = html
          .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ");
        const hosts = (re: RegExp) =>
          [
            ...new Set(
              [...html.matchAll(re)]
                .map((m) => {
                  try {
                    return new URL(m[1], res.url).hostname;
                  } catch {
                    return "";
                  }
                })
                .filter(Boolean),
            ),
          ].slice(0, 6);
        pages.push({
          url,
          final: res.url,
          status: res.status,
          bytes: html.length,
          visibleChars: visible.length,
          scripts: (html.match(/<script/gi) ?? []).length,
          builder: /wix\.com|wixstatic/i.test(html)
            ? "wix"
            : /squarespace/i.test(html)
              ? "squarespace"
              : /square\.site|squareup/i.test(html)
                ? "square"
                : /wp-content/i.test(html)
                  ? "wordpress"
                  : /godaddy|img1\.wsimg/i.test(html)
                    ? "godaddy"
                    : /popmenu/i.test(html)
                      ? "popmenu"
                      : /bentobox/i.test(html)
                        ? "bentobox"
                        : null,
          iframes: hosts(/<iframe[^>]+src=["']([^"']+)/gi),
          pdfs: [...html.matchAll(/href=["']([^"']+\.pdf[^"']*)/gi)].length,
          menuImages: [...html.matchAll(/<img[^>]+(?:src|alt)=["'][^"']*menu[^"']*["']/gi)].length,
          jsonLd: (html.match(/application\/ld\+json/gi) ?? []).length,
          priceCount: (visible.match(/\$\s?\d+(\.\d\d)?/g) ?? []).length,
          sample: body.sample === true ? visible.slice(0, 1500) : undefined,
          dataHints: [
            ...new Set(
              [
                ...html.matchAll(
                  /["']?((?:user|site|store|owner|location|merchant|restaurant)_?id)["']?\s*[:=]\s*["']?([\w-]{3,40})/gi,
                ),
              ].map((m) => `${m[1]}=${m[2]}`),
            ),
          ].slice(0, 8),
          apiPaths: [
            ...new Set(
              [
                ...html.matchAll(
                  /(https?:)?\/\/([a-z0-9.-]+)(\/[^"'\s<>]*\/api\/[^"'\s<>?]{0,60})/gi,
                ),
              ].map((m) => `${m[2]}${m[3]}`),
            ),
          ].slice(0, 6),
          ordering: hosts(
            /href=["'](https?:\/\/[^"']*(?:toasttab|chownow|doordash|ubereats|grubhub|clover|square|menufy|slicelife|order)[^"']*)/gi,
          ),
        });
      } catch (e) {
        pages.push({ url, error: e instanceof Error ? e.message.slice(0, 120) : "failed" });
      }
    }
    return json({ ok: true, kind: "site", place: place.name, website: place.website, pages });
  }
  if (body.kind === "discovery") {
    // Discovery reliability check across places (not stored): counts by kind, chains matched, errors, time.
    const points = (Array.isArray(body.points) ? body.points : []).slice(0, 3) as {
      lat?: unknown;
      lng?: unknown;
      label?: unknown;
    }[];
    const { discover } = await import("../discovery");
    const { franchiseKey } = await import("../chains");
    const results = [];
    for (const p of points) {
      const lat = Number(p.lat);
      const lng = Number(p.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      )
        continue;
      const started = Date.now();
      const trace: import("../discovery").MapTrace = [];
      const found = await discover(lat, lng, { trace, fresh: true }).catch((e: unknown) => ({
        places: [],
        provider: "none" as const,
        error: String(e).slice(0, 120),
      }));
      const kinds: Record<string, number> = {};
      for (const place of found.places) for (const k of place.kinds) kinds[k] = (kinds[k] ?? 0) + 1;
      results.push({
        label: String(p.label ?? "").slice(0, 60),
        ms: Date.now() - started,
        provider: found.provider,
        error: found.error ?? null,
        places: found.places.length,
        chains: found.places.filter((x) => franchiseKey(x.name)).length,
        withWebsite: found.places.filter((x) => x.website).length,
        nearest: found.places.reduce((m, x) => Math.min(m, x.miles), 99),
        kinds,
        trace,
      });
    }
    return json({ ok: true, kind: "discovery", results });
  }
  if (body.kind === "directory-bench" && Array.isArray(body.ids)) {
    // Cycle 2 independent benchmark: named places from GSG's own directory (ids only, never URLs),
    // researched fresh, with every stage measured and one classified outcome per place.
    const ids = (body.ids as unknown[])
      .filter((id): id is string => typeof id === "string" && /^ov-[0-9a-f-]{36}$/.test(id))
      .slice(0, 2);
    const { directoryByIds } = await import("../directory");
    const { directoryPlace } = await import("../discovery");
    const { researchPlace } = await import("../menu-intel");
    const { rememberPlaces } = await import("../place-registry");
    const { safeFetch } = await import("../safe-fetch");
    const { eligibleMeal } = await import("../rank");
    const { plateTotals } = await import("../order");
    const { classify } = await import("../research/independent-bench");
    const results = [];
    for (const row of await directoryByIds(ids)) {
      const place = { ...directoryPlace(row), miles: 0, mapsUrl: "" };
      await rememberPlaces([place]);
      let probe: import("../research/independent-bench").SiteProbe | null = null;
      let probeMs = 0;
      if (place.website) {
        const t = Date.now();
        try {
          const res = await safeFetch(place.website, { timeoutMs: 8_000, maxBytes: 4_000_000 });
          const html = res.text;
          const visible = html
            .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/\s+/g, " ");
          const digits = (row.phone ?? "").replace(/\D/g, "").slice(-7);
          const house = (row.address ?? "").match(/^\d+/)?.[0];
          probe = {
            status: res.status,
            finalHost: new URL(res.url).hostname,
            visibleChars: visible.length,
            scripts: (html.match(/<script/gi) ?? []).length,
            builder: /wix\.com|wixstatic/i.test(html)
              ? "wix"
              : /squarespace/i.test(html)
                ? "squarespace"
                : /square\.site|squareup/i.test(html)
                  ? "square"
                  : /wp-content/i.test(html)
                    ? "wordpress"
                    : /godaddy|img1\.wsimg/i.test(html)
                      ? "godaddy"
                      : /popmenu/i.test(html)
                        ? "popmenu"
                        : /bentobox/i.test(html)
                          ? "bentobox"
                          : null,
            pdfs: [...html.matchAll(/href=["']([^"']+\.pdf[^"']*)/gi)].length,
            menuImages: [...html.matchAll(/<img[^>]+(?:src|alt)=["'][^"']*menu[^"']*["']/gi)]
              .length,
            menuLinks: [...html.matchAll(/<a[^>]+href=["'][^"']*menu[^"']*["']/gi)].length,
            ordering: [
              ...new Set(
                [
                  ...html.matchAll(
                    /href=["'](https?:\/\/[^"']*(?:toasttab|chownow|doordash|ubereats|grubhub|clover|square\.site|squareup|menufy|slicelife|beyondmenu|order\.online|menusifu|hungerrush|orderyoyo|gloriafood)[^"']*)/gi,
                  ),
                ]
                  .map((m) => {
                    try {
                      return new URL(m[1]).hostname;
                    } catch {
                      return "";
                    }
                  })
                  .filter(Boolean),
              ),
            ].slice(0, 4),
            parked:
              /domain (is )?for sale|this domain (may be|is) (for sale|parked)|buy this domain|parkingcrew|sedoparking|domain has expired/i.test(
                visible,
              ),
            corroborated: Boolean(
              (digits.length === 7 && visible.replace(/\D/g, "").includes(digits)) ||
              (house && new RegExp(`\\b${house}\\b`).test(visible)),
            ),
          };
        } catch (e) {
          probe = { error: e instanceof Error ? e.message.slice(0, 120) : "failed" };
        }
        probeMs = Date.now() - t;
      }
      const started = Date.now();
      const research = await researchPlace(place).catch((e: unknown) => ({
        evidence: "INSUFFICIENT",
        orders: [] as import("../order").Order[],
        note: String(e).slice(0, 120),
        sourceUrl: undefined,
      }));
      const researchMs = Date.now() - started;
      const usableOrders = research.orders.filter((o) => {
        const t = plateTotals(o.lines);
        return t.known.p && t.known.cal && t.p > 0 && t.cal > 0;
      });
      const eligible = research.orders.filter((o) => eligibleMeal(o, place.lane));
      const trace =
        (await import("../research-trace"))
          .recentTraces()
          .filter((t) => t.id === place.id)
          .at(-1)
          ?.rows.slice(-16)
          .map((r) => `${r.ms}ms ${r.branch} ${r.event} ${r.detail ?? ""}`.trim()) ?? [];
      const verdict = classify({
        website: place.website ?? null,
        probe,
        items: research.orders.length,
        usable: usableOrders.length,
        eligible: eligible.length,
        trace: [research.note ?? "", ...trace].join(" "),
      });
      results.push({
        id: row.id,
        place: row.name,
        lane: place.lane,
        category: row.category,
        locality: row.locality,
        website: place.website ?? null,
        probe,
        probeMs,
        researchMs,
        evidence: research.evidence,
        note: (research.note ?? "").slice(0, 160),
        items: research.orders.length,
        usable: usableOrders.length,
        eligible: eligible.length,
        published: research.orders.filter((o) => o.nutritionStatus === "published").length,
        estimated: research.orders.filter((o) => o.nutritionStatus === "estimated").length,
        sources: [...new Set(research.orders.map((o) => o.sourceUrl).filter(Boolean))].slice(0, 3),
        sample: eligible.slice(0, 4).map((o) => o.title),
        trace,
        ...verdict,
      });
      console.log(
        "[gsg-benchmark]",
        JSON.stringify({
          kind: "directory-bench",
          build: build(),
          id: row.id,
          outcome: verdict.outcome,
          ms: researchMs,
        }),
      );
    }
    return json({ ok: true, kind: "directory-bench", results });
  }
  const kind =
    body.kind === "independent" ? "independent" : body.kind === "stores" ? "stores" : "chains";
  const bench = await import("../research/benchmark");
  const runId = typeof body.run === "string" && body.run ? body.run : bench.newRunId(kind);
  if (!RUN_ID.test(runId) || !runId.startsWith(kind))
    return json({ ok: false, error: "unknown run" }, 400);
  const stored = await storedSubjects(runId);
  const log = (subject: string, verdict: string, ms: number) =>
    console.log(
      "[gsg-benchmark]",
      JSON.stringify({ run: runId, build: build(), subject, verdict, ms }),
    );

  if (kind === "independent") {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
      return json({ ok: false, error: "location required" }, 400);
    const n = Math.min(Math.max(Number(body.n ?? 5) || 5, 1), 8);
    const { discover } = await import("../discovery");
    const { researchPlace } = await import("../menu-intel");
    const { franchiseKey } = await import("../chains");
    // A new run reads the map fresh once; later batches of the same run reuse that answer.
    let found = await discover(lat, lng, { fresh: body.fresh === true && stored.length === 0 });
    if (found.places.length === 0 && body.fresh === true) found = await discover(lat, lng);
    if (found.places.length > 0)
      await (await import("../place-registry")).rememberPlaces(found.places);
    // Live map unavailable: measure the places GSG already found near this point (labelled in the result).
    if (found.places.length === 0) {
      const { knownPlacesNear } = await import("../place-registry");
      const known = await knownPlacesNear(lat, lng).catch(() => []);
      if (known.length)
        found = { places: known, provider: "none", error: "known places (live map unavailable)" };
    }
    const picks = found.places
      .filter((p) => !p.chainSlug && !franchiseKey(p.name) && p.foodService === "kitchen")
      .slice(0, n);
    const done = new Set(stored);
    const todo = picks.filter((p) => !done.has(`independent:${p.id}`)).slice(0, INDEPENDENT_BATCH);
    const results = [];
    for (const place of todo) {
      const started = Date.now();
      const research = await researchPlace(place).catch((e) => ({
        evidence: "INSUFFICIENT",
        orders: [],
        note: String(e).slice(0, 120),
      }));
      const result = {
        place: place.name,
        hasWebsite: Boolean(place.website),
        ms: Date.now() - started,
        evidence: research.evidence,
        items: research.orders.length,
        published: research.orders.filter((o) => o.nutritionStatus === "published").length,
        priced: research.orders.filter((o) => o.price != null).length,
        estimated: research.orders.filter((o) => o.nutritionStatus === "estimated").length,
        trace:
          (await import("../research-trace"))
            .recentTraces()
            .filter((t) => t.id === place.id)
            .at(-1)
            ?.rows.slice(-14)
            .map((r) => `${r.ms}ms ${r.branch} ${r.event} ${r.detail ?? ""}`.trim()) ?? [],
        kinds: place.kinds,
        cuisine: place.cuisine ?? null,
        sample: research.orders
          .slice(0, 8)
          .map(
            (o) =>
              `${o.title}${o.price != null ? ` $${o.price}` : ""}${o.nutritionStatus === "published" ? " [pub]" : o.nutritionStatus === "estimated" ? ` [est ${o.lines[0]?.p ?? "?"}g]` : ""}`,
          ),
        sources: [...new Set(research.orders.map((o) => o.sourceUrl).filter(Boolean))].slice(0, 3),
      };
      results.push(result);
      await storeResult(runId, `independent:${place.id}`, "independent", result);
      log(`independent:${place.id}`, String(research.evidence), result.ms);
    }
    const measured = stored.length + results.length;
    return json({
      ok: true,
      run: runId,
      kind,
      total: picks.length,
      measured,
      done: measured >= picks.length,
      discovered: found.places.length,
      discoveryNote: found.error ?? null,
      results,
    });
  }

  const { safeFetch } = await import("../safe-fetch");
  const { researchChainOfficial } = await import("../chain-research");
  const fetcher = async (target: string) => {
    try {
      const res = await safeFetch(target, { timeoutMs: 8_000, maxBytes: 4_000_000 });
      return { url: res.url, status: res.status, text: res.text, contentType: res.contentType };
    } catch {
      return null;
    }
  };
  if (kind === "stores" && body.lat !== undefined) {
    // Locate real chain locations near a point in their chains' official store directories.
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
      return json({ ok: false, error: "location required" }, 400);
    const { discover } = await import("../discovery");
    const { franchiseKey, officialDomains } = await import("../chains");
    const { locateStorePage } = await import("../store-directory");
    const { researchStorePage } = await import("../chain-research");
    const found = await discover(lat, lng);
    const picks = found.places
      .filter((p) => {
        const slug = franchiseKey(p.name);
        return slug && officialDomains(slug).length > 0;
      })
      .slice(0, 12);
    const done = new Set(stored);
    const todo = picks.filter((p) => !done.has(`locate:${p.id}`)).slice(0, 1);
    const results = [];
    for (const place of todo) {
      const slug = franchiseKey(place.name) as string;
      const started = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<{ url: null; reason: string }>((resolve) => {
        timer = setTimeout(() => resolve({ url: null, reason: "deadline" }), CHAIN_DEADLINE_MS);
      });
      const located = await Promise.race([
        locateStorePage(slug, place, { fetcher }).catch((e: unknown) => ({
          url: null,
          reason: `error: ${String(e).slice(0, 100)}`,
        })),
        late,
      ]);
      clearTimeout(timer);
      const store =
        "method" in located && Date.now() - started < 45_000
          ? await researchStorePage(slug, { ...place, website: located.url }, { fetcher }).catch(
              () => null,
            )
          : null;
      // What a customer would be shown at this location now (DEC-040).
      const { serveChainMenu } = await import("../chain-serve");
      const { customerOrders } = await import("../order");
      const menu = await serveChainMenu(place).catch(() => null);
      const shown = menu ? customerOrders(menu.orders).orders : [];
      const served = menu
        ? {
            confirmed: menu.confirmed,
            chainMenu: menu.chainMenu,
            unconfirmed: menu.unconfirmed,
            notOffered: menu.notOffered,
            reasons: menu.reasons,
            shown: shown.length,
            sample: shown
              .slice(0, 5)
              .map((o) => ({
                title: o.title,
                availability: o.availability ?? null,
                scope: o.scope ?? null,
              })),
          }
        : null;
      const result = {
        place: place.name,
        chain: slug,
        listedWebsite: place.website ?? null,
        located,
        store,
        served,
        ms: Date.now() - started,
      };
      results.push(result);
      await storeResult(runId, `locate:${place.id}`, "stores", result);
      log(`locate:${place.id}`, "method" in located ? located.method : located.reason, result.ms);
    }
    const measured = stored.length + results.length;
    return json({
      ok: true,
      run: runId,
      kind,
      total: picks.length,
      measured,
      done: measured >= picks.length,
      discovery: {
        places: found.places.length,
        provider: found.provider,
        error: found.error ?? null,
      },
      results,
    });
  }
  if (kind === "stores") {
    // Official store directories of the benchmark chains (store confirmation diagnostics).
    const { probeStoreDirectory } = await import("../chain-research");
    const done = new Set(stored.map((x) => x.replace(/^stores:/, "")));
    const todo = bench.BENCHMARK_CHAINS.filter((c) => !done.has(c)).slice(0, ENGINE_BATCH);
    const probe = async (slug: string) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<{ chain: string; status: string }>((resolve) => {
        timer = setTimeout(() => resolve({ chain: slug, status: "deadline" }), CHAIN_DEADLINE_MS);
      });
      const r = await Promise.race([
        probeStoreDirectory(slug, { fetcher }).catch((e) => ({
          chain: slug,
          status: "error",
          error: String(e).slice(0, 160),
        })),
        late,
      ]);
      clearTimeout(timer);
      return r;
    };
    const results = await Promise.all(todo.map(probe));
    for (const r of results) {
      await storeResult(runId, `stores:${r.chain}`, "stores", r);
      log(`stores:${r.chain}`, String(r.status), "ms" in r ? (r.ms as number) : 0);
    }
    const measured = stored.length + results.length;
    return json({
      ok: true,
      run: runId,
      kind,
      total: bench.BENCHMARK_CHAINS.length,
      measured,
      done: measured >= bench.BENCHMARK_CHAINS.length,
      results,
    });
  }
  const todo = bench.pendingChains(bench.BENCHMARK_CHAINS, stored, ENGINE_BATCH);
  const measure = async (
    slug: string,
  ): Promise<import("../research/benchmark").EngineBenchmark> => {
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), CHAIN_DEADLINE_MS);
    });
    const outcome = await Promise.race([
      researchChainOfficial(slug, { fetcher }).catch((e) => ({
        status: "error" as const,
        error: String(e).slice(0, 160),
      })),
      late,
    ]);
    clearTimeout(timer);
    const research = outcome && "research" in outcome ? outcome.research : undefined;
    const saved = outcome?.status === "saved";
    const coverage = saved && "coverage" in outcome && outcome.coverage;
    const items = research?.items ?? [];
    return {
      chain: slug,
      engine: research?.engine ?? "engine/1",
      stages: {
        reachable: research?.stages.reachable ?? false,
        sourceDiscovered: research?.stages.sourceDiscovered ?? false,
        extracted: research?.stages.extracted ?? false,
        validated: research?.stages.validated ?? false,
        nutritionPublished: research?.stages.nutritionPublished ?? false,
        // Items without published nutrition that an estimate could later cover (never shown as published).
        nutritionEstimable: items.filter((i) => !i.nutrition).length,
        saved,
        locationApplicability: !saved
          ? "not_applicable"
          : coverage
            ? "all_us_statement"
            : "needs_store_evidence",
        customerVisible: !saved ? "no" : coverage ? "now_everywhere" : "after_store_confirmation",
      },
      failure:
        outcome === null
          ? "deadline"
          : outcome.status === "error"
            ? `error: ${outcome.error}`
            : (research?.failure ?? (saved ? null : "not_saved")),
      items: items.length,
      withNutrition: items.filter((i) => i.nutrition).length,
      bestMethod: research?.bestMethod ?? null,
      menuSources: research?.menuSources.slice(0, 4) ?? [],
      nutritionSources: research?.nutritionSources.slice(0, 4) ?? [],
      ms: Date.now() - started,
      attempts: (research?.attempts ?? [])
        .slice(0, 16)
        .map((a) => ({
          url: a.finalUrl ?? a.url,
          outcome: a.outcome,
          status: a.status,
          ms: a.ms,
          methods: a.methods as Record<string, number>,
          valid: a.valid,
          ...(a.reason ? { reason: a.reason.slice(0, 120) } : {}),
          ...(a.sample ? { sample: a.sample } : {}),
        })),
      candidates: research?.candidates.slice(0, 10) ?? [],
      sample: items
        .slice(0, 10)
        .map((i) => ({
          name: i.name,
          nutrition: Boolean(i.nutrition),
          price: i.price != null,
          via: i.via,
          category: i.category?.slice(0, 80) ?? null,
        })),
      diagnostics: bench.capJson(research?.diagnostics ?? null, 6000),
    };
  };
  const results = await Promise.all(todo.map(measure));
  for (const r of results) {
    await storeResult(runId, `chain:${r.chain}`, "chain", r);
    log(
      `chain:${r.chain}`,
      r.stages.saved ? "saved" : r.stages.validated ? "validated" : (r.failure ?? "none"),
      r.ms,
    );
  }
  const measured = stored.filter((s) => s.startsWith("chain:")).length + results.length;
  return json({
    ok: true,
    run: runId,
    kind,
    total: bench.BENCHMARK_CHAINS.length,
    measured,
    done: measured >= bench.BENCHMARK_CHAINS.length,
    results,
  });
}
