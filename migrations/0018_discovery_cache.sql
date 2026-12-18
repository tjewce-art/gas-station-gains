-- Shared discovery answers per ~1 km cell for 30 minutes, so many customers in
-- one area cost one map query (DISC-10 allows a cache of up to 30 minutes).
create table if not exists gsg_discovery_cache (
  cell text primary key,
  result_json text not null,
  fetched_at timestamptz not null default now()
);
