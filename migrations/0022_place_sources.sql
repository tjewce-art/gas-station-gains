-- Place sources (DEC-080): every source that adds places to the directory, and what each run found.
-- Additive only. One row per source and area check, so the admin page can show which sources
-- find what, where (the "learning ledger"); and one row per place and source that listed it.
create table if not exists gsg_source_run (
  id bigserial primary key,
  source text not null,          -- e.g. 'osm', 'nyc-doh'
  region text not null,          -- coverage region, e.g. 'NY'
  cell text not null,            -- ~1 km area key
  checked integer not null,      -- places the source returned
  matched integer not null,      -- already in the directory
  added integer not null,        -- new places added
  ok boolean not null,           -- false: the source did not answer
  ms integer not null,
  at timestamptz not null default now()
);
create index if not exists gsg_source_run_source on gsg_source_run (source, at desc);

create table if not exists gsg_place_source (
  place_id text not null,
  source text not null,
  region text not null,
  first_seen timestamptz not null default now(),
  primary key (place_id, source)
);
