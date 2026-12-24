-- Serving hours a store's own official page states for its dayparts (breakfast,
-- late night, when the regular menu starts). Store-specific facts override the
-- chain's general hours; never inferred.
alter table gsg_chain_location add column if not exists daypart_hours jsonb;
alter table gsg_chain_location add column if not exists daypart_source_url text;
