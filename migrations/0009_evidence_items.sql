-- Database-level evidence enforcement (EVD-03, OC-4 §7; DEC-028). Additive only.
--
-- One row per served meal, with the evidence record the register requires. The
-- database itself refuses an item that breaks the evidence rules, so no code
-- path, old or new, can store a servable meal without them:
--   * every item has a known evidence class other than INSUFFICIENT;
--   * an http(s) source URL, a source identity method and a retrieval time;
--   * a third-party chain listing is never "official";
--   * an official establishment menu is tied by the official domain or a link from it;
--   * an applicable official chain menu records its scope.
-- Applicability (DEC-025) and the source host are computed by the database from
-- those facts; a writer cannot set them.
--
-- The customer path serves only items from this table (src/lib/food-store.ts).
-- gsg_menu keeps one summary row per menu key; its orders_json stays as history.

create table if not exists gsg_menu_item (
  menu_key text not null references gsg_menu (place_id) on delete cascade,
  version integer not null,
  item_id text not null,
  position integer not null default 0,
  title text not null check (length(btrim(title)) > 0),
  evidence text not null check (evidence in ('OFFICIAL_ESTABLISHMENT', 'OFFICIAL_CHAIN_APPLICABLE', 'SECONDARY_SOURCED', 'INDEPENDENT_EVIDENCE')),
  identity text not null check (identity in ('official-domain', 'linked-from-official', 'name-and-locality', 'chain-listing')),
  source_url text not null check (source_url ~* '^https?://[^/\s]+'),
  source_host text generated always as (lower(substring(source_url from '^[A-Za-z]+://([^/:?#]+)'))) stored,
  scope text,
  retrieved_at timestamptz not null,
  expires_at timestamptz not null,
  excerpt text,
  applicability text generated always as (
    case
      when evidence = 'OFFICIAL_CHAIN_APPLICABLE' then 'chain_verified'
      when identity = 'chain-listing' then 'chain_unconfirmed'
      else 'establishment'
    end
  ) stored,
  order_json text not null,
  stored_at timestamptz not null default now(),
  primary key (menu_key, version, item_id),
  constraint gsg_item_listing_never_official check (identity <> 'chain-listing' or evidence not in ('OFFICIAL_ESTABLISHMENT', 'OFFICIAL_CHAIN_APPLICABLE')),
  constraint gsg_item_official_tied check (evidence <> 'OFFICIAL_ESTABLISHMENT' or identity in ('official-domain', 'linked-from-official')),
  constraint gsg_item_chain_scope check (evidence <> 'OFFICIAL_CHAIN_APPLICABLE' or (scope is not null and length(btrim(scope)) > 0)),
  constraint gsg_item_dates check (expires_at > retrieved_at)
);
create index if not exists gsg_menu_item_latest on gsg_menu_item (menu_key, version desc);

-- What the customer path may read: unexpired items of the latest stored version.
create or replace view gsg_servable_item as
select i.*
from gsg_menu_item i
where i.expires_at > now()
  and i.version = (select max(v.version) from gsg_menu_item v where v.menu_key = i.menu_key);

-- New writes to gsg_menu must use a current evidence class. NOT VALID: rows
-- already stored under pre-Phase-1 labels are kept for forensics (owner: do not
-- purge) and are never served; only new inserts and updates are checked.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gsg_menu_evidence_known') then
    alter table gsg_menu add constraint gsg_menu_evidence_known
      check (evidence in ('OFFICIAL_ESTABLISHMENT', 'OFFICIAL_CHAIN_APPLICABLE', 'SECONDARY_SOURCED', 'INDEPENDENT_EVIDENCE', 'INSUFFICIENT')) not valid;
  end if;
end $$;
