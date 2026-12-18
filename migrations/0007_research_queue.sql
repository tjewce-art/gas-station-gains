-- Durable research queue (PAR-04, INF-03, PERF-03; owner Phase 1 review §4–§5).
-- Additive only. gsg_research_job (0002) is kept for history and no longer used.
create table if not exists gsg_research_queue (
  key text primary key,
  place_json text not null,
  status text not null check (status in ('queued', 'running', 'done', 'failed')),
  priority integer not null default 0,
  demand integer not null default 1,
  attempts integer not null default 0,
  max_attempts integer not null default 4,
  lease_owner text,
  lease_until timestamptz not null default 'epoch',
  slot integer,
  source_host text,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_demand_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists gsg_research_queue_ready on gsg_research_queue (status, next_attempt_at, priority desc);

-- Global worker slots: a job runs only while it holds one. The number of slots in
-- use (GSG_RESEARCH_SLOTS) is the hard cap on research running across all servers.
create table if not exists gsg_worker_slot (
  slot integer primary key,
  lease_owner text,
  lease_until timestamptz not null default 'epoch'
);
