-- Real-device timing samples (PERF-07, PERF-26; owner Phase 1 review §3, §6).
-- Additive only. Aggregate measurements: no location, IP address, user id,
-- device identifier or place name is stored. The collector prunes rows older
-- than 30 days.
create table if not exists gsg_timing (
  id bigserial primary key,
  metric text not null,
  ms integer not null check (ms >= 0 and ms <= 600000),
  cache text not null default 'na',
  kind text not null default 'na',
  lane text not null default 'na',
  device text not null default 'na',
  outcome text not null default 'ok',
  build text not null default 'unknown',
  created_at timestamptz not null default now()
);
create index if not exists gsg_timing_recent on gsg_timing (created_at, metric);
