-- OWNER-RUN ONLY. Not a migration; never applied automatically.
--
-- An earlier draft of migrations/0003_phase1_quarantine.sql (commit 056e912,
-- pushed 2026-12-08) also DELETED legacy-labelled rows from gsg_menu after
-- copying them to gsg_menu_quarantine. That draft could have run only if a
-- Vercel Preview build had DATABASE_URL set (unverified). The current 0003 is
-- copy-only and preview builds no longer migrate.
--
-- If the deleted rows are wanted back in gsg_menu (for the code on main), run
-- the whole block below. It is one transaction: all rows come back or none do.
--
-- Migration 0009 (DEC-028) refuses NEW gsg_menu rows with pre-Phase-1 labels.
-- If it has been applied, the block lifts that check for this one restore and
-- puts it back (NOT VALID, so existing rows stay) before committing.
begin;
create temp table _gsg_restore_flag on commit drop as
  select exists (select 1 from pg_constraint where conname = 'gsg_menu_evidence_known') as had;
alter table gsg_menu drop constraint if exists gsg_menu_evidence_known;

insert into gsg_menu (place_id, evidence, note, source_url, orders_json, researched_at, expires_at, version)
select q.place_id, q.evidence, q.note, q.source_url, q.orders_json,
       coalesce(q.researched_at, now()), coalesce(q.expires_at, now()), coalesce(q.version, 1)
from gsg_menu_quarantine q
where q.reason = 'pre_phase1_evidence_label'
  and exists (select 1 from gsg_place p where p.id = q.place_id)
on conflict (place_id) do nothing;

do $$
begin
  if (select had from _gsg_restore_flag) then
    alter table gsg_menu add constraint gsg_menu_evidence_known
      check (evidence in ('OFFICIAL_ESTABLISHMENT', 'OFFICIAL_CHAIN_APPLICABLE', 'SECONDARY_SOURCED', 'INDEPENDENT_EVIDENCE', 'INSUFFICIENT')) not valid;
  end if;
end $$;
commit;

-- Check first (read-only):
--   select count(*) from gsg_menu_quarantine where reason = 'pre_phase1_evidence_label';
--   select count(*) from gsg_menu where evidence not in
--     ('OFFICIAL_ESTABLISHMENT','OFFICIAL_CHAIN_APPLICABLE','SECONDARY_SOURCED','INDEPENDENT_EVIDENCE','INSUFFICIENT');
