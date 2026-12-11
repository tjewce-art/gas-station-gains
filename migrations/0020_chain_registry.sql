-- Chains detected from the directory itself (DEC-051), so a chain is recognized in any region
-- the directory covers without anyone typing its name. A chain is a website domain shared by
-- three or more locations under one name (brand, else name, normalized). Derived data only:
-- rebuilt from gsg_directory after every directory import (directory.ts detectChains). Rows that
-- are no longer detected are marked detected = false, never deleted (DEC-009).
create table if not exists gsg_chain_registry (
  domain text primary key,              -- registrable domain, e.g. 'krispykrunchy.com'; the chain's identity
  name text not null,                   -- most common location name
  kind text not null,                   -- 'restaurant' or 'convenience'
  locations integer not null,
  regions text[] not null default '{}',
  detected boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists gsg_chain_name (
  name_key text primary key,            -- normalized brand or name of a location
  domain text not null references gsg_chain_registry(domain),
  locations integer not null,
  updated_at timestamptz not null default now()
);
