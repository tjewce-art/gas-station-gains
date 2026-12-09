-- Customer "not sold here" reports temporarily hide an item at one location and
-- ask for the store to be re-checked (DEC-040). Reports never change menus or
-- nutrition; a suppression only expires or is extended by further reports.
create table if not exists gsg_item_suppression (
  place_id text not null,
  item_key text not null,
  reporters text[] not null,
  suppressed_until timestamptz not null,
  revalidate boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (place_id, item_key)
);
create index if not exists gsg_feedback_client_kind on gsg_feedback (client_bucket, kind, created_at desc);
