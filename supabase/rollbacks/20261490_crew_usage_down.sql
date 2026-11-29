-- Rolls back 20261490000000_crew_usage.sql: the token usage rows (and their history) and the two functions go away. Nothing else depends on them.
DROP FUNCTION IF EXISTS public.crew_usage_summary(integer, text);
DROP FUNCTION IF EXISTS public.crew_log_usage(uuid, text, text, bigint, bigint, bigint, bigint, numeric, integer, bigint);
DROP TABLE IF EXISTS public.crew_run_usage;
