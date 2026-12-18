-- Verified chain menu applicability (OC-5 "Chain intelligence"; CHN-02…08, DEC-029).
-- Additive only. A chain's official menu is stored once per version; item rules
-- say where and when the chain offers each item; serving applies the rules to a
-- location's facts in memory (src/lib/chain-rules.ts). Real-time stock is never
-- stored or claimed here.

create table if not exists gsg_chain_menu_version (
  chain_slug text not null,
  version_id text not null,
  status text not null check (status in ('pending', 'current', 'superseded')),
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  source_name text not null check (length(btrim(source_name)) > 0),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  extractor_version text not null check (length(btrim(extractor_version)) > 0),
  -- What the chain's OWN source says the menu covers. Null = not stated: national
  -- items then stay unconfirmed. A coverage claim must quote its statement and source.
  coverage_kind text check (coverage_kind in ('all_us', 'states')),
  coverage_states text[],
  coverage_statement text,
  coverage_source_url text,
  coverage_recorded_by text,
  retrieved_at timestamptz not null,
  expires_at timestamptz not null,
  revalidated_at timestamptz,
  superseded_at timestamptz,
  item_count integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (chain_slug, version_id),
  constraint gsg_chain_coverage_quoted check (
    coverage_kind is null
    or (coverage_statement is not null and length(btrim(coverage_statement)) >= 10
        and coverage_source_url is not null and coverage_source_url ~* '^https?://[^/\s]+')
  ),
  constraint gsg_chain_coverage_states check (coverage_kind is distinct from 'states' or coalesce(array_length(coverage_states, 1), 0) > 0),
  constraint gsg_chain_version_dates check (expires_at > retrieved_at)
);
create index if not exists gsg_chain_menu_version_current on gsg_chain_menu_version (chain_slug, status, retrieved_at desc);

create table if not exists gsg_chain_item_rule (
  chain_slug text not null,
  version_id text not null,
  item_key text not null,
  position integer not null default 0,
  title text not null check (length(btrim(title)) > 0),
  scope_kind text not null check (scope_kind in ('national', 'regional', 'states', 'locations')),
  region text,
  states text[],
  excluded_states text[],
  place_ids text[],
  participating boolean not null default false,
  limited_time boolean not null default false,
  season_from date,
  season_to date,
  daypart_label text check (daypart_label in ('breakfast', 'lunch', 'dinner', 'late_night', 'other')),
  daypart_start text check (daypart_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  daypart_end text check (daypart_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  requires text[] check (requires <@ array['hot_food', 'made_to_order', 'roller_grill', 'pizza', 'bakery', 'fryer', 'fresh_case']::text[]),
  order_json text not null,
  primary key (chain_slug, version_id, item_key),
  foreign key (chain_slug, version_id) references gsg_chain_menu_version (chain_slug, version_id) on delete cascade,
  constraint gsg_chain_rule_states check (scope_kind not in ('regional', 'states') or coalesce(array_length(states, 1), 0) > 0),
  constraint gsg_chain_rule_places check (scope_kind <> 'locations' or coalesce(array_length(place_ids, 1), 0) > 0),
  constraint gsg_chain_rule_season check ((season_from is null) = (season_to is null) and (season_from is null or season_from <= season_to)),
  constraint gsg_chain_rule_daypart check (daypart_label is not null or (daypart_start is null and daypart_end is null))
);

-- Menu version history: what changed between versions. "removed" = discontinued.
create table if not exists gsg_chain_item_change (
  chain_slug text not null,
  item_key text not null,
  title text not null,
  change text not null check (change in ('added', 'removed', 'changed')),
  from_version text,
  to_version text not null,
  changed_at timestamptz not null default now()
);
create index if not exists gsg_chain_item_change_recent on gsg_chain_item_change (chain_slug, changed_at desc);

-- Location facts (shared, cheap, reused): identity, state, time zone, preparation
-- capabilities (convenience stores). Null capabilities = not known.
alter table gsg_chain_location add column if not exists capabilities text[];
alter table gsg_chain_location add column if not exists capabilities_source_url text;
alter table gsg_chain_location add column if not exists capabilities_checked_at timestamptz;
alter table gsg_chain_location add column if not exists time_zone text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gsg_chain_location_capabilities_known') then
    alter table gsg_chain_location add constraint gsg_chain_location_capabilities_known
      check (capabilities is null or (capabilities <@ array['hot_food', 'made_to_order', 'roller_grill', 'pizza', 'bakery', 'fryer', 'fresh_case']::text[]
             and capabilities_source_url is not null and capabilities_source_url ~* '^https?://[^/\s]+'));
  end if;
end $$;

-- A recorded store-level fact about one item (offered / not offered), with its source.
create table if not exists gsg_chain_location_exception (
  place_id text not null,
  chain_slug text not null,
  item_key text not null,
  kind text not null check (kind in ('offered', 'not_offered')),
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  checked_at timestamptz not null,
  recorded_by text not null default 'research',
  primary key (place_id, chain_slug, item_key)
);
