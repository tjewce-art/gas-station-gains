-- Adaptive research intelligence (OC-8 §3; DEC-037).
-- What worked and what failed, per establishment scope ('chain:<slug>' or
-- 'site:<domain>') and source URL, so later research (another location of the
-- same chain, a revalidation) starts with the best-known source and method and
-- skips known dead ends until they are due for a recheck. No page text is stored.

create table if not exists gsg_source_intel (
  scope text not null check (scope ~ '^(chain|site):[a-z0-9._-]{2,120}$'),
  url text not null check (url ~* '^https?://'),
  kind text not null check (kind in ('menu', 'nutrition', 'pdf', 'location', 'order', 'home')),
  method text,
  structure text,
  fingerprint text check (fingerprint is null or fingerprint ~ '^[0-9a-f]{64}$'),
  successes integer not null default 0 check (successes >= 0),
  failures integer not null default 0 check (failures >= 0),
  last_outcome text not null,
  last_failure text,
  items integer not null default 0,
  with_nutrition integer not null default 0,
  avg_ms integer,
  engine text not null,
  last_checked_at timestamptz not null default now(),
  last_success_at timestamptz,
  primary key (scope, url)
);
create index if not exists gsg_source_intel_scope on gsg_source_intel (scope, successes desc, last_checked_at desc);

create table if not exists gsg_site_research (
  scope text primary key check (scope ~ '^(chain|site):[a-z0-9._-]{2,120}$'),
  site text not null check (site ~* '^https?://'),
  failure text,
  stages jsonb not null,
  best_method text,
  best_url text,
  items integer not null default 0,
  with_nutrition integer not null default 0,
  ms integer not null,
  attempts integer not null default 0,
  engine text not null,
  checked_at timestamptz not null default now(),
  next_check_after timestamptz not null
);
