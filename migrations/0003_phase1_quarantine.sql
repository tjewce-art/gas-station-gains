-- Phase 1 (register INT-14, INT-15): menus stored under pre-Phase-1 evidence labels
-- are copied into a quarantine table for revalidation and forensics. Nothing is
-- deleted. The Phase 1 code refuses to serve legacy labels on read.
create table if not exists gsg_menu_quarantine (
  place_id text not null,
  evidence text not null,
  note text not null,
  source_url text,
  orders_json text not null,
  researched_at timestamptz,
  expires_at timestamptz,
  version integer,
  reason text not null,
  quarantined_at timestamptz not null default now()
);

insert into gsg_menu_quarantine (place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version, reason)
select place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version, 'pre_phase1_evidence_label'
from gsg_menu
where evidence not in ('OFFICIAL_ESTABLISHMENT', 'OFFICIAL_CHAIN_APPLICABLE', 'SECONDARY_SOURCED', 'INDEPENDENT_EVIDENCE', 'INSUFFICIENT')
  and not exists (select 1 from gsg_menu_quarantine q where q.place_id = gsg_menu.place_id and q.reason = 'pre_phase1_evidence_label');

-- Copy only. Rows are NOT removed from gsg_menu: the code on main may still read
-- them, and the owner has not approved a purge. The Phase 1 code never serves a
-- legacy label (food-store readMenu filters them), so the copy is enough.

-- Server-side establishment identity (DIR-04, SEC-01): the provider record the server resolved.
alter table gsg_place add column if not exists place_json text;
alter table gsg_place add column if not exists resolved_at timestamptz;
