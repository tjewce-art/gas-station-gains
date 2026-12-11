import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

/**
 * /admin — the owner's beta dashboard (DEC-036). Sign in once with the admin
 * password (sent only in a POST body; the server sets an HttpOnly session
 * cookie). Shows readiness checks, runs benchmarks automatically in batches
 * and saves them to the beta database, and lists feedback and review items.
 * Every API it calls answers 404 without a valid session.
 */
export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [{ title: "GSG beta admin" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: AdminPage,
});

type Check = { id: string; state: "pass" | "fail" | "warn"; title: string; detail: string };
type Status = {
  build: string;
  overall: Check["state"];
  checks: Check[];
  health: { environment?: string; branch?: string; commit?: string };
  migrations: { expected: number; applied: number };
  counts: { feedbackNew: number | null; reviewOpen: number | null; benchmarkRuns: number | null };
};
type Run = { run_id: string; kind: string; subjects: number; started_at: string; finished_at: string; build: string };
type EngineSummary = { chains: number; stages: Record<string, number>; failures: Record<string, number>; methods: Record<string, number>; items: number; withNutrition: number; customerVisibleNow: number; medianResearchMs: number | null };
type RunDetail = {
  run: string;
  total: number | null;
  engine?: boolean;
  summary: ({ chains: number; verdicts: Record<string, number>; readable: number; robotsRestricted: number; medianMenuMs: number | null } & Partial<EngineSummary>) | null;
  results: { subject: string; kind: string; result: Record<string, unknown> | null }[];
};
type Feedback = { id: number; kind: string; place_name: string | null; item_title: string | null; message: string | null; build: string; status: string; created_at: string };
type Review = { id: number; kind: string; chain_slug?: string | null; item_key?: string | null; detail?: string | null; created_at?: string };

const CARD = "rounded-2xl bg-[#101411]/80 p-4 ring-1 ring-line";
const BUTTON = "min-h-11 rounded-xl bg-accent px-4 text-sm font-bold text-accent-ink disabled:opacity-60";
const QUIET = "min-h-11 rounded-xl bg-[#1c231e] px-4 text-sm font-semibold text-fg disabled:opacity-60";
const ICON: Record<Check["state"], string> = { pass: "✅", warn: "⚠️", fail: "❌" };
const VERDICT: Record<string, string> = {
  readable_with_nutrition: "Menu and nutrition readable",
  readable_menu_only: "Menu readable, no nutrition",
  needs_browser: "Needs a browser (JavaScript site)",
  blocked: "Blocked automated reading",
  robots_disallowed: "robots.txt says no",
  unreachable: "Could not reach",
  no_domain: "No official site known",
};

async function api<T>(path: string, init?: RequestInit): Promise<{ status: number; body: T | null }> {
  const response = await fetch(path, { credentials: "same-origin", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = (await response.json().catch(() => null)) as T | null;
  return { status: response.status, body };
}

function AdminPage() {
  const [state, setState] = useState<"loading" | "signin" | "ready">("loading");
  const [status, setStatus] = useState<Status | null>(null);
  const refresh = useCallback(async () => {
    const res = await api<Status>("/api/admin/status");
    if (res.status === 200 && res.body) {
      setStatus(res.body);
      setState("ready");
    } else setState("signin");
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 p-4 text-fg">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">GSG beta admin</h1>
        {state === "ready" ? (
          <button
            type="button"
            className={QUIET}
            onClick={() => void api("/api/admin/session", { method: "DELETE" }).then(() => setState("signin"))}
          >
            Sign out
          </button>
        ) : null}
      </header>
      {state === "loading" ? <p className="text-muted">Checking…</p> : null}
      {state === "signin" ? <SignIn onDone={() => void refresh()} /> : null}
      {state === "ready" && status ? (
        <>
          <StatusCard status={status} onRefresh={() => void refresh()} />
          <BenchmarkCard onChange={() => void refresh()} />
          <FeedbackCard />
          <ReviewCard />
          <CoverageCard />
          <section className={CARD}>
            <h2 className="font-bold">Phone timing</h2>
            <p className="mt-1 text-sm text-muted">Anonymous timings from real phones using the beta.</p>
            <a className="mt-2 inline-block text-sm font-semibold text-accent underline" href="/api/timing/report?device=mobile&format=text" target="_blank" rel="noreferrer">
              Open timing report
            </a>
          </section>
        </>
      ) : null}
    </main>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await api<{ ok: boolean; error?: string }>("/api/admin/session", { method: "POST", body: JSON.stringify({ token }) });
    setBusy(false);
    setToken("");
    if (res.status === 200) onDone();
    else setError(res.body?.error ?? "Sign-in failed.");
  }
  return (
    <form className={CARD} onSubmit={(e) => void submit(e)}>
      <h2 className="font-bold">Sign in</h2>
      <p className="mt-1 text-sm text-muted">Enter the beta admin password. You stay signed in on this device for 12 hours.</p>
      <input
        className="mt-3 block min-h-11 w-full rounded-xl bg-[#1c231e] px-3 text-sm text-fg"
        type="password"
        autoComplete="current-password"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        aria-label="Admin password"
      />
      <button type="submit" className={`${BUTTON} mt-3`} disabled={busy || token.length < 24}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {error ? <p className="mt-2 text-sm text-[#ffb547]">{error}</p> : null}
    </form>
  );
}

function StatusCard({ status, onRefresh }: { status: Status; onRefresh: () => void }) {
  const banner = status.overall === "pass" ? "Beta is ready." : status.overall === "warn" ? "Beta works, with notes below." : "Something needs fixing before testing.";
  return (
    <section className={CARD} data-testid="admin-status">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">
          {ICON[status.overall]} {banner}
        </h2>
        <button type="button" className={QUIET} onClick={onRefresh}>
          Re-check
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">
        Build {status.build} · {status.health.environment} · branch {status.health.branch} · migrations {status.migrations.applied}/{status.migrations.expected}
      </p>
      <ul className="mt-3 flex flex-col gap-2">
        {status.checks.map((check) => (
          <li key={check.id} className="text-sm">
            <span className="font-semibold">
              {ICON[check.state]} {check.title}
            </span>
            <span className="block text-muted">{check.detail}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        New reports: {status.counts.feedbackNew ?? "–"} · Open review items: {status.counts.reviewOpen ?? "–"} · Benchmark runs: {status.counts.benchmarkRuns ?? "–"}
      </p>
    </section>
  );
}

type BatchReply = { ok: boolean; run: string; total: number; measured: number; done: boolean; error?: string };

function BenchmarkCard({ onChange }: { onChange: () => void }) {
  const [runs, setRuns] = useState<Run[]>([]);
  const [progress, setProgress] = useState<{ label: string; measured: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const loadRuns = useCallback(async () => {
    const res = await api<{ runs: Run[] }>("/api/admin/benchmark");
    setRuns(res.body?.runs ?? []);
  }, []);
  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  async function open(run: string) {
    const res = await api<RunDetail>(`/api/admin/benchmark?run=${encodeURIComponent(run)}`);
    setDetail(res.body);
  }

  async function drive(kind: "chains" | "independent", extra: Record<string, unknown>, run?: string) {
    setError(null);
    setDetail(null);
    let current = run;
    const label = kind === "chains" ? "Chain benchmark" : "Nearby restaurants";
    setProgress({ label, measured: 0, total: 0 });
    // Each request measures one batch and saves it; repeat until the run is complete.
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const res = await api<BatchReply>("/api/admin/benchmark", { method: "POST", body: JSON.stringify({ kind, run: current, ...extra }) });
      if (res.status !== 200 || !res.body?.ok) {
        setError(res.status === 404 ? "Your session expired. Sign in again." : `Stopped: ${res.body?.error ?? `server answered ${res.status}`}. Use Resume to continue.`);
        break;
      }
      current = res.body.run;
      setProgress({ label, measured: res.body.measured, total: res.body.total });
      if (res.body.done) break;
    }
    setProgress(null);
    await loadRuns();
    onChange();
    if (current) await open(current);
  }

  function nearby() {
    if (!navigator.geolocation) return setError("This browser cannot share location.");
    navigator.geolocation.getCurrentPosition(
      (pos) => void drive("independent", { lat: Number(pos.coords.latitude.toFixed(3)), lng: Number(pos.coords.longitude.toFixed(3)), n: 5 }),
      () => setError("Location was not shared."),
      { enableHighAccuracy: false, timeout: 15_000 },
    );
  }

  const busy = progress !== null;
  return (
    <section className={CARD} data-testid="admin-benchmark">
      <h2 className="font-bold">Real-world benchmark</h2>
      <p className="mt-1 text-sm text-muted">
        Checks whether each of the 31 benchmark chains' official menus can be read (obeying robots.txt). It runs by itself in batches and saves every result to the beta database. Keep this page open
        for about 3–5 minutes.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={BUTTON} disabled={busy} onClick={() => void drive("chains", {})}>
          Run chain benchmark
        </button>
        <button type="button" className={QUIET} disabled={busy} onClick={nearby}>
          Test restaurants near me
        </button>
      </div>
      <p className="mt-1 text-xs text-muted">“Near me” uses your current location once, rounded to about 100 m, only to find nearby independent restaurants. Use it away from home if you prefer.</p>
      {progress ? (
        <div className="mt-3" aria-live="polite">
          <p className="text-sm">
            {progress.label}: {progress.measured}
            {progress.total ? ` of ${progress.total}` : ""} done…
          </p>
          <div className="mt-1 h-2 w-full rounded bg-[#1c231e]">
            <div className="h-2 rounded bg-accent" style={{ width: `${progress.total ? Math.round((progress.measured / progress.total) * 100) : 5}%` }} />
          </div>
        </div>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[#ffb547]">{error}</p> : null}
      {runs.length ? (
        <ul className="mt-4 flex flex-col gap-1 text-sm">
          {runs.map((run) => {
            const incomplete = run.kind === "chain" && run.subjects < 31;
            return (
              <li key={`${run.run_id}-${run.kind}`} className="flex flex-wrap items-center gap-2">
                <button type="button" className="font-semibold text-accent underline" onClick={() => void open(run.run_id)}>
                  {new Date(run.finished_at).toLocaleString()}
                </button>
                <span className="text-muted">
                  {run.kind === "chain" ? `${run.subjects}/31 chains` : `${run.subjects} restaurants`} · build {run.build}
                </span>
                {incomplete ? (
                  <button type="button" className="text-xs font-semibold text-accent underline" disabled={busy} onClick={() => void drive("chains", {}, run.run_id)}>
                    Resume
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">No runs yet.</p>
      )}
      {detail ? <RunView detail={detail} /> : null}
    </section>
  );
}

const STAGE_LABEL: Record<string, string> = {
  reachable: "Website reachable",
  sourceDiscovered: "Menu source found",
  extracted: "Menu data extracted",
  validated: "Real food items validated",
  nutritionPublished: "Published nutrition read",
  saved: "Menu saved",
};

function RunView({ detail }: { detail: RunDetail }) {
  if (detail.engine && detail.summary?.stages) {
    const s = detail.summary as EngineSummary;
    return (
      <div className="mt-4 border-t border-line pt-3" data-testid="admin-run">
        <ul className="text-sm">
          {Object.entries(STAGE_LABEL).map(([key, label]) => (
            <li key={key}>
              {label}: <span className="font-semibold">{s.stages[key] ?? 0}</span> of {s.chains}
            </li>
          ))}
          <li>
            Shown to customers everywhere now: <span className="font-semibold">{s.customerVisibleNow}</span> (others after each store is confirmed)
          </li>
        </ul>
        <p className="mt-1 text-xs text-muted">
          {s.items} items, {s.withNutrition} with published nutrition{s.medianResearchMs != null ? ` · median research ${Math.round(s.medianResearchMs / 100) / 10} s` : ""}
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <tbody>
              {detail.results.map((row) => {
                const r = (row.result ?? {}) as { chain?: string; stages?: Record<string, unknown>; items?: number; withNutrition?: number; failure?: string | null; bestMethod?: string | null };
                return (
                  <tr key={row.subject} className="border-t border-line align-top">
                    <td className="py-1 pr-2 font-semibold">{r.chain}</td>
                    <td className="py-1 pr-2">{r.stages?.saved ? `Saved: ${r.items} items, ${r.withNutrition} with nutrition (${r.bestMethod})` : r.stages?.validated ? `Validated ${r.items} items` : `Not yet: ${r.failure ?? "unknown"}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 border-t border-line pt-3" data-testid="admin-run">
      {detail.summary ? (
        <>
          <p className="text-sm font-semibold">
            Readable: {detail.summary.readable} of {detail.summary.chains} chains
            {detail.summary.medianMenuMs != null ? ` · median page ${Math.round(detail.summary.medianMenuMs)} ms` : ""}
          </p>
          <ul className="mt-1 text-sm text-muted">
            {Object.entries(detail.summary.verdicts).map(([verdict, n]) => (
              <li key={verdict}>
                {VERDICT[verdict] ?? verdict}: {n}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-muted">
            <tr>
              <th className="py-1 pr-2">Subject</th>
              <th className="py-1 pr-2">Result</th>
              <th className="py-1">Notes</th>
            </tr>
          </thead>
          <tbody>
            {detail.results.map((row) => {
              const r = row.result ?? {};
              const menu = (r.menu ?? null) as { itemsParsed?: number; withNutrition?: number } | null;
              const label =
                row.kind === "chain"
                  ? `${VERDICT[String(r.verdict)] ?? String(r.verdict)}${menu ? ` (${menu.itemsParsed ?? 0} items, ${menu.withNutrition ?? 0} with nutrition)` : ""}`
                  : `${String(r.evidence)} · ${String(r.items ?? 0)} items, ${String(r.published ?? 0)} with nutrition`;
              return (
                <tr key={row.subject} className="border-t border-line align-top">
                  <td className="py-1 pr-2 font-semibold">{row.kind === "chain" ? String(r.chain) : String(r.place)}</td>
                  <td className="py-1 pr-2">{label}</td>
                  <td className="py-1 text-muted">{Array.isArray(r.notes) ? (r.notes as string[]).join("; ") : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FeedbackCard() {
  const [reports, setReports] = useState<Feedback[] | null>(null);
  useEffect(() => {
    void api<{ reports: Feedback[] }>("/api/admin/feedback").then((res) => setReports(res.body?.reports ?? []));
  }, []);
  return (
    <section className={CARD}>
      <h2 className="font-bold">Problem reports</h2>
      {reports === null ? <p className="text-sm text-muted">Loading…</p> : null}
      {reports?.length === 0 ? <p className="mt-1 text-sm text-muted">No reports yet.</p> : null}
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {reports?.slice(0, 50).map((r) => (
          <li key={r.id}>
            <span className="font-semibold">{r.kind.replace(/_/g, " ")}</span>
            {r.place_name ? ` · ${r.place_name}` : ""}
            {r.item_title ? ` · ${r.item_title}` : ""}
            <span className="block text-muted">
              {r.message ?? ""} ({new Date(r.created_at).toLocaleString()}, build {r.build}, {r.status})
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewCard() {
  const [open, setOpen] = useState<Review[] | null>(null);
  useEffect(() => {
    void api<{ open: Review[] }>("/api/admin/review").then((res) => setOpen(res.body?.open ?? []));
  }, []);
  return (
    <section className={CARD}>
      <h2 className="font-bold">Chain evidence review</h2>
      <p className="mt-1 text-sm text-muted">Exceptions the automatic chain checks could not settle. Items here stay hidden from customers.</p>
      {open?.length === 0 ? <p className="mt-1 text-sm text-muted">Nothing waiting.</p> : null}
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        {open?.slice(0, 50).map((item) => (
          <li key={item.id}>
            <span className="font-semibold">{item.kind.replace(/_/g, " ")}</span>
            {item.chain_slug ? ` · ${item.chain_slug}` : ""}
            {item.item_key ? ` · ${item.item_key}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

type CoverageRow = {
  slug: string;
  name: string;
  locations: number;
  websiteReached: boolean;
  menuRead: number;
  nutritionRead: number;
  stores: { sampled: number; usable1: number; usable5: number } | null;
  failure: string | null;
};
type PilotSide = { chains: number; menus: number; nutrition: number; locations: number; usable1: number; usable5: number; fetches: number; mb: number; seconds: number };
type Coverage = {
  chains: CoverageRow[];
  totals: { found: number; websiteReached: number; menuRead: number; nutritionRead: number; chains: number };
  detected: number;
  pilot: { run: string; steps: number; done: number; summary: { before: PilotSide; after: PilotSide } } | null;
};

/** Chains through five stages (DEC-052): found, website reached, menu read, nutrition read, stores usable. */
function CoverageCard() {
  const [data, setData] = useState<Coverage | null>(null);
  const [busy, setBusy] = useState("");
  const [running, setRunning] = useState(false);
  const load = useCallback(async () => {
    const res = await api<Coverage>("/api/admin/coverage");
    setData(res.body);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const runPilot = async () => {
    setRunning(true);
    try {
      await pilotLoop();
    } finally {
      setRunning(false);
    }
  };
  const pilotLoop = async () => {
    let run: string | undefined = data?.pilot && data.pilot.done < data.pilot.steps ? data.pilot.run : undefined;
    for (;;) {
      setBusy(`Pilot running${run ? ` (${run})` : ""}…`);
      const res = await api<{ ok: boolean; run: string; finished: boolean; done: number }>("/api/admin/coverage", {
        method: "POST",
        body: JSON.stringify({ action: "pilot", run }),
      });
      if (!res.body?.ok) {
        setBusy(`Pilot stopped (HTTP ${res.status}). Press again to continue.`);
        return;
      }
      run = res.body.run;
      setBusy(`Pilot running: step ${res.body.done} of ${(data?.pilot?.steps ?? 85)}`);
      if (res.body.finished) break;
    }
    setBusy("Pilot finished.");
    await load();
  };
  const rebuild = async () => {
    setRunning(true);
    setBusy("Rebuilding chain list…");
    const res = await api<{ rebuild: { status: string } }>("/api/admin/coverage", {
      method: "POST",
      body: JSON.stringify({ action: "rebuild" }),
    });
    setBusy(`Rebuild: ${res.body?.rebuild.status ?? `HTTP ${res.status}`}`);
    setRunning(false);
    await load();
  };
  const t = data?.totals;
  const side = (label: string, x: PilotSide) => (
    <li>
      <span className="font-semibold">{label}</span>: menus {x.menus}/{x.chains}, nutrition {x.nutrition}, stores with a usable meal{" "}
      {x.usable1} of {x.locations}, with 5 or more {x.usable5} · {x.fetches} pages, {x.mb} MB, {x.seconds} s
    </li>
  );
  return (
    <section className={CARD}>
      <h2 className="font-bold">Chain coverage</h2>
      <p className="mt-1 text-sm text-muted">
        {data ? `${data.detected} chains detected from the directory. ` : ""}Locations at each stage:
      </p>
      {t ? (
        <p className="mt-1 text-sm">
          Found {t.found} · Website reached {t.websiteReached} · Menu read {t.menuRead} · Nutrition read {t.nutritionRead}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={BUTTON} disabled={running} onClick={() => void runPilot()}>
          Run chain pilot
        </button>
        <button type="button" className={BUTTON} disabled={running} onClick={() => void rebuild()}>
          Rebuild chain list
        </button>
      </div>
      {busy ? <p className="mt-2 text-sm">{busy}</p> : null}
      {data?.pilot ? (
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          <li>
            Pilot {data.pilot.run}: {data.pilot.done} of {data.pilot.steps} steps
          </li>
          {side("Before", data.pilot.summary.before)}
          {side("After", data.pilot.summary.after)}
        </ul>
      ) : null}
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {data?.chains.slice(0, 100).map((c) => (
          <li key={c.slug}>
            {c.name} · {c.locations} · {c.websiteReached ? "site ✓" : "site ✗"} · menu {c.menuRead} · nutrition {c.nutritionRead}
            {c.stores ? ` · stores ${c.stores.usable1}/${c.stores.sampled} usable, ${c.stores.usable5} with 5+` : ""}
            {c.failure ? ` · ${c.failure}` : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}
