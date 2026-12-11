-- Chain research pilot results (DEC-052): before/after rows per chain in gsg_benchmark.
alter table gsg_benchmark drop constraint if exists gsg_benchmark_kind_check;
alter table gsg_benchmark add constraint gsg_benchmark_kind_check check (kind in ('chain', 'independent', 'stores', 'pilot'));
