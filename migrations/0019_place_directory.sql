-- Geographic place directory (Cycle 2, DEC-047): lean establishment records imported from
-- Overture Maps places for a covered region (first: New York State). Discovery reads this
-- table inside coverage instead of public map servers. Only fields GSG uses are kept.
-- Records are never deleted by a refresh: missing ones become listed = false, and a record
-- whose source id changed is linked to its successor (legacy_ids), so saved menus and
-- research stay attached.
create table if not exists gsg_directory (
  id text primary key,                 -- 'ov-' || Overture id
  name text not null,
  lat double precision not null,
  lng double precision not null,
  category text,                       -- Overture taxonomy primary
  kinds text not null,                 -- GSG kinds, comma separated (fuel, convenience, fast_food, restaurant, deli, cafe, bakery, supermarket)
  address text,
  locality text,
  postcode text,
  phone text,
  website text,
  brand text,
  brand_wikidata text,
  confidence real,
  open boolean not null default true,  -- false: the source marks it permanently closed
  listed boolean not null default true,-- false: absent from the latest imported release
  legacy_ids text[] not null default '{}', -- earlier ids (map ids, older source ids) of the same establishment
  superseded_by text,
  region text not null,                -- coverage region, e.g. 'NY'
  source_release text not null,
  first_release text not null,
  updated_at timestamptz not null default now()
);
create index if not exists gsg_directory_geo on gsg_directory (lat, lng) where listed and open;
create index if not exists gsg_directory_town on gsg_directory (region, lower(locality)) where listed and open;

-- Regions the directory covers, with the release and extent imported.
create table if not exists gsg_directory_coverage (
  region text primary key,
  source text not null,
  source_release text not null,
  min_lat double precision not null,
  min_lng double precision not null,
  max_lat double precision not null,
  max_lng double precision not null,
  places integer not null,
  imported_at timestamptz not null default now()
);
