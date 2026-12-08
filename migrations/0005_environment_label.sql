-- Database environment label (owner Phase 1 review, DEC-024). One row at most.
-- The migrator writes "production" when it runs in production and
-- "isolated-preview" / "isolated-development" elsewhere. A database labelled
-- "production" is refused by every non-production runtime and migrator while it
-- is reached at the same host. A Neon branch copied from production has a
-- different host fingerprint, so it is recognised as a copy, not production.
-- Additive only: no existing table or row changes.
create table if not exists gsg_environment (
  id integer primary key default 1 check (id = 1),
  label text not null,
  host_fingerprint text,
  labeled_at timestamptz not null default now()
);
