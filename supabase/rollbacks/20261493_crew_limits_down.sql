-- Rolls back 20261493000000_crew_limits.sql: the limits stop applying at once, and the held-back log and settings go away.
-- The CFO's 20 runs a day (set by that migration) stays; clear it with: UPDATE crew_agent_private SET max_runs_per_day = NULL WHERE agent_id IN (SELECT id FROM crew_agents WHERE slug = 'cfo');
DROP TRIGGER IF EXISTS crew_wake_limits ON public.crew_wake_queue;
DROP FUNCTION IF EXISTS public.crew_limits_status();
DROP FUNCTION IF EXISTS public.crew_set_limits(bigint, integer, integer, boolean, text);
DROP FUNCTION IF EXISTS public.crew_wake_limits();
DROP FUNCTION IF EXISTS public.crew_limits_tokens_since(timestamptz);
DROP FUNCTION IF EXISTS public.crew_limits_day_start(text);
DROP TABLE IF EXISTS public.crew_limit_hits;
DROP TABLE IF EXISTS public.crew_limits;
