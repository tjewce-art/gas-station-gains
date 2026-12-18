-- Official store directories (DEC-038): one row per store page a chain's own
-- sitemaps list, shared by every customer and location. Coordinates and the
-- matched location are filled only from the store page itself, when read.
create table if not exists gsg_chain_store_page (
  chain_slug text not null,
  url text not null check (url ~* '^https?://[^/\s]+'),
  state text check (state ~ '^[A-Z]{2}$'),
  tokens text not null default '',
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  place_id text,
  match_method text check (match_method in ('geo', 'address')),
  checked_at timestamptz,
  listed_at timestamptz not null default now(),
  primary key (chain_slug, url)
);
create index if not exists gsg_chain_store_page_state on gsg_chain_store_page (chain_slug, state);
create index if not exists gsg_chain_store_page_place on gsg_chain_store_page (place_id) where place_id is not null;

-- When each chain's directory was last read (so it is read once, then refreshed).
create table if not exists gsg_chain_store_directory (
  chain_slug text primary key,
  stores integer not null default 0,
  read_at timestamptz not null,
  outcome text not null
);

alter table gsg_benchmark drop constraint if exists gsg_benchmark_kind_check;
alter table gsg_benchmark add constraint gsg_benchmark_kind_check check (kind in ('chain', 'independent', 'stores'));
