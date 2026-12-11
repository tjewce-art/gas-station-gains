-- Durable, cross-instance abuse limits and paid-provider ledger (register SEC-04,
-- FIN-03, FIN-07). Additive only: nothing existing is changed or deleted.

-- Fixed one-minute windows per (action, client) and for global research starts.
create table if not exists gsg_rate_window (
  bucket text not null,
  window_start bigint not null,
  hits integer not null default 0,
  primary key (bucket, window_start)
);

-- Per-provider daily calls and estimated spend. The overall daily total stays in
-- gsg_spend_day (migration 0002), which is the row the daily cap is enforced on.
create table if not exists gsg_provider_spend (
  day text not null,
  provider text not null,
  calls integer not null default 0,
  estimated_usd double precision not null default 0,
  primary key (day, provider)
);
