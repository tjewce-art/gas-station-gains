export type TraceRow = { ms: number; branch: string; event: string; detail?: string };

type Trace = { id: string; name: string; started: number; rows: TraceRow[] };

const traces: Trace[] = [];

export function beginTrace(id: string, name: string) {
  const trace: Trace = { id, name, started: Date.now(), rows: [] };
  traces.push(trace);
  if (traces.length > 60) traces.shift();
  return trace;
}

export function mark(id: string, branch: string, event: string, detail?: string) {
  const trace = [...traces].reverse().find((item) => item.id === id) ?? beginTrace(id, id);
  trace.rows.push({ ms: Date.now() - trace.started, branch, event, detail });
}

export function recentTraces() {
  return traces.map((trace) => ({
    id: trace.id,
    name: trace.name,
    started: new Date(trace.started).toISOString(),
    rows: trace.rows,
  }));
}
