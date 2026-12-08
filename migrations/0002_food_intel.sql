create table if not exists gsg_place (
  id text primary key,
  name text not null,
  address text,
  lat double precision,
  lng double precision,
  cuisine text,
  food_service text,
  updated_at timestamptz not null default now()
);

create table if not exists gsg_menu (
  place_id text primary key references gsg_place (id),
  evidence text not null,
  note text not null,
  source_url text,
  orders_json text not null,
  researched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  version integer not null default 1
);

create table if not exists gsg_research_job (
  place_id text primary key,
  status text not null,
  started_at timestamptz not null default now(),
  locked_until timestamptz not null
);

create table if not exists gsg_spend_day (
  day text primary key,
  calls integer not null default 0,
  estimated_usd double precision not null default 0
);
