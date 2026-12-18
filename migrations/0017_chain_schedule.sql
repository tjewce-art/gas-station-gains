-- A chain's own published national serving schedule (breakfast, late night, when
-- the regular menu starts), read from its official pages during chain research.
-- Applied to every store unless the store's own page states its hours (DEC-041).
-- Only unqualified statements are recorded; a missing statement removes nothing.
create table if not exists gsg_chain_schedule (
  chain_slug text primary key,
  dayparts jsonb not null,
  source_url text not null,
  recorded_at timestamptz not null default now()
);
