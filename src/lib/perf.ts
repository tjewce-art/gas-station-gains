/**
 * Performance instrumentation (register PERF-07; owner speed requirement).
 * Every measurement is logged as one JSON line (visible in Vercel function logs)
 * and kept in a small per-instance window for percentile snapshots.
 * These are measurements, not claims: report them only with their sample size.
 */

const WINDOW = 500;
const samples = new Map<string, number[]>();

export type PerfTags = Record<string, string | number | boolean | undefined>;

export function recordMetric(name: string, ms: number, tags: PerfTags = {}) {
  const list = samples.get(name) ?? [];
  list.push(ms);
  if (list.length > WINDOW) list.shift();
  samples.set(name, list);
  if (process.env.GSG_METRICS_LOG !== "0" && process.env.NODE_ENV !== "test") {
    console.log(JSON.stringify({ gsg_metric: name, ms: Math.round(ms), ...tags }));
  }
}

export async function timed<T>(name: string, work: () => Promise<T>, tags: PerfTags = {}): Promise<T> {
  const started = performance.now();
  try {
    return await work();
  } finally {
    recordMetric(name, performance.now() - started, tags);
  }
}

function percentile(sorted: number[], p: number) {
  if (sorted.length === 0) return null;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, index)]);
}

export function perfSnapshot() {
  const out: Record<string, { n: number; p50: number | null; p95: number | null; p99: number | null }> = {};
  for (const [name, list] of samples) {
    const sorted = [...list].sort((a, b) => a - b);
    out[name] = { n: sorted.length, p50: percentile(sorted, 50), p95: percentile(sorted, 95), p99: percentile(sorted, 99) };
  }
  return out;
}

export function resetPerf() {
  samples.clear();
}
