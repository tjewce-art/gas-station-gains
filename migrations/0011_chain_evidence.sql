-- Autonomous chain verification and evidence provenance (OC-6 §1, §3; OC-5 item 2;
-- DEC-030, DEC-031). Additive only: no existing row is changed or removed.

-- One store's own official menu page (store directory / location menu / ordering
-- page on the chain's official domain). Evidence for that store, and a sample for
-- corroborating the chain's menu elsewhere.
create table if not exists gsg_chain_location_menu (
  place_id text not null,
  chain_slug text not null,
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  source_name text not null check (length(btrim(source_name)) > 0),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
  extractor_version text not null check (length(btrim(extractor_version)) > 0),
  state text check (state ~ '^[A-Z]{2}$'),
  item_keys text[] not null,
  unmatched integer not null default 0,
  checked_at timestamptz not null,
  primary key (place_id, chain_slug)
);
create index if not exists gsg_chain_location_menu_chain on gsg_chain_location_menu (chain_slug, checked_at desc);

alter table gsg_chain_location add column if not exists capabilities_complete boolean not null default false;

-- Exceptions that need a person: conflicting, ambiguous or unusual evidence.
-- Routine verification never waits on this queue.
create table if not exists gsg_review_item (
  id bigserial primary key,
  kind text not null check (kind in ('mixed_availability', 'location_menu_mismatch', 'qualified_coverage', 'source_conflict', 'other')),
  chain_slug text,
  place_id text,
  item_key text,
  detail text not null,
  evidence_urls text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution text,
  resolved_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  constraint gsg_review_resolved check (status = 'open' or (resolution is not null and resolved_by is not null and resolved_at is not null))
);
create unique index if not exists gsg_review_item_open on gsg_review_item (kind, coalesce(chain_slug, ''), coalesce(place_id, ''), coalesce(item_key, '')) where status = 'open';

-- Evidence provenance on served items (OC-5 item 2).
alter table gsg_menu_item add column if not exists source_name text;
alter table gsg_menu_item add column if not exists fingerprint text;
alter table gsg_menu_item add column if not exists extractor_version text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gsg_item_fingerprint_hex') then
    alter table gsg_menu_item add constraint gsg_item_fingerprint_hex check (fingerprint is null or fingerprint ~ '^[0-9a-f]{64}$');
  end if;
end $$;

-- Every source supporting a served item, with its role and authority (multiple sources).
create table if not exists gsg_item_source (
  menu_key text not null,
  version integer not null,
  item_id text not null,
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  source_name text not null check (length(btrim(source_name)) > 0),
  role text not null check (role in ('menu', 'nutrition', 'applicability', 'price')),
  authority integer not null check (authority between 0 and 4),
  retrieved_at timestamptz,
  primary key (menu_key, version, item_id, source_url, role),
  foreign key (menu_key, version, item_id) references gsg_menu_item (menu_key, version, item_id) on delete cascade
);

-- Revalidation history: every re-read of a source, whether its content changed.
create table if not exists gsg_source_check (
  id bigserial primary key,
  subject text not null,
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  fingerprint text check (fingerprint is null or fingerprint ~ '^[0-9a-f]{64}$'),
  outcome text not null check (outcome in ('unchanged', 'changed', 'new', 'failed')),
  detail text,
  checked_at timestamptz not null default now()
);
create index if not exists gsg_source_check_subject on gsg_source_check (subject, checked_at desc);
