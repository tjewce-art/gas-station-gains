-- Chain applicability (CHN-02, CHN-04; DEC-025). Additive only.
-- One official scope record per chain and menu version, reused for every location.
create table if not exists gsg_chain_scope (
  chain_slug text not null,
  menu_version text not null,
  scope_kind text not null check (scope_kind in ('all_us', 'states')),
  states text[],
  source_url text not null,
  checked_at timestamptz not null,
  expires_at timestamptz not null,
  primary key (chain_slug, menu_version)
);

-- Per-location identity and the resulting decision. Real-time stock is never stored here.
create table if not exists gsg_chain_location (
  place_id text not null,
  chain_slug text not null,
  identity_method text,
  identity_source_url text,
  state text,
  status text not null check (status in ('verified', 'unconfirmed')),
  reason text,
  decided_at timestamptz not null default now(),
  primary key (place_id, chain_slug)
);
