-- Customer reports and real-world benchmark results (OC-7 §14, §20; DEC-035).
-- Additive only.

-- A customer report never changes served data by itself: it is a signal for
-- research, revalidation and moderation (status), with abuse limits in code.
create table if not exists gsg_feedback (
  id bigserial primary key,
  kind text not null check (kind in ('unavailable_item', 'wrong_price', 'wrong_nutrition', 'wrong_place_info', 'wrong_hours', 'missing_item', 'wrong_location', 'closed', 'app_problem', 'other')),
  place_id text,
  place_name text,
  item_title text,
  message text check (message is null or length(message) <= 1000),
  build text,
  client_bucket text,
  status text not null default 'new' check (status in ('new', 'confirmed', 'rejected', 'actioned')),
  created_at timestamptz not null default now()
);
create index if not exists gsg_feedback_recent on gsg_feedback (created_at desc);

create table if not exists gsg_benchmark (
  run_id text not null,
  subject text not null,
  kind text not null check (kind in ('chain', 'independent')),
  result_json text not null,
  measured_at timestamptz not null default now(),
  build text,
  primary key (run_id, subject)
);
