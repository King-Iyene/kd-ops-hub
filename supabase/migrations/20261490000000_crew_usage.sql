-- What each AI executive's run cost in tokens, so the owner can SEE it (per agent, per day, per week).
-- The daemon reports one row per finished run through the Crew gateway (op log_usage, with the agent's own key). Only the company owner can read
-- the rows; nobody can write them from the app (no client policy): the only door is the service function below.

CREATE TABLE IF NOT EXISTS public.crew_run_usage (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id           uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  created_at         timestamptz NOT NULL DEFAULT now(),
  model              text NOT NULL DEFAULT 'unknown',
  kind               text NOT NULL DEFAULT 'other' CHECK (kind IN ('routine', 'executor', 'sweep', 'meeting', 'other')),
  input_tokens       bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens      bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cache_read_tokens  bigint NOT NULL DEFAULT 0 CHECK (cache_read_tokens >= 0),
  cache_write_tokens bigint NOT NULL DEFAULT 0 CHECK (cache_write_tokens >= 0),
  -- the API-equivalent list price when the run reported one (on a Claude plan login the owner pays through the plan); null = unknown
  cost_usd           numeric(12, 6) CHECK (cost_usd IS NULL OR cost_usd >= 0),
  turns              integer NOT NULL DEFAULT 0 CHECK (turns >= 0),
  duration_ms        bigint NOT NULL DEFAULT 0 CHECK (duration_ms >= 0)
);
CREATE INDEX IF NOT EXISTS crew_run_usage_agent_idx ON public.crew_run_usage (agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS crew_run_usage_created_idx ON public.crew_run_usage (created_at DESC);

ALTER TABLE public.crew_run_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_run_usage_owner_read ON public.crew_run_usage;
CREATE POLICY crew_run_usage_owner_read ON public.crew_run_usage FOR SELECT TO authenticated USING (public.crew_is_company_owner());
REVOKE ALL ON TABLE public.crew_run_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.crew_run_usage TO authenticated;
GRANT SELECT, INSERT ON TABLE public.crew_run_usage TO service_role;

-- One run's usage, written by the gateway for the calling agent. Every number is bounded; a bad value never breaks the run, it is clamped.
CREATE OR REPLACE FUNCTION public.crew_log_usage(
  p_agent uuid, p_model text, p_kind text, p_input bigint, p_output bigint, p_cache_read bigint, p_cache_write bigint,
  p_cost numeric, p_turns integer, p_duration_ms bigint
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'no such active agent'; END IF;
  INSERT INTO public.crew_run_usage (agent_id, model, kind, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd, turns, duration_ms)
  VALUES (
    p_agent, left(coalesce(nullif(btrim(p_model), ''), 'unknown'), 80),
    CASE WHEN p_kind IN ('routine', 'executor', 'sweep', 'meeting') THEN p_kind ELSE 'other' END,
    greatest(0, least(coalesce(p_input, 0), 1000000000)), greatest(0, least(coalesce(p_output, 0), 1000000000)),
    greatest(0, least(coalesce(p_cache_read, 0), 1000000000)), greatest(0, least(coalesce(p_cache_write, 0), 1000000000)),
    CASE WHEN p_cost IS NULL OR p_cost < 0 OR p_cost >= 1000 THEN NULL ELSE round(p_cost, 6) END,
    greatest(0, least(coalesce(p_turns, 0), 10000)), greatest(0, least(coalesce(p_duration_ms, 0), 86400000))
  ) RETURNING id INTO v_id;
  RETURN v_id;
END $f$;
REVOKE ALL ON FUNCTION public.crew_log_usage(uuid, text, text, bigint, bigint, bigint, bigint, numeric, integer, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_log_usage(uuid, text, text, bigint, bigint, bigint, bigint, numeric, integer, bigint) TO service_role;

-- Daily totals per agent for the last p_days days (days are cut in the viewer's time zone, so "today" matches the owner's clock). Owner only.
-- cost_usd is null for a day when none of its runs reported a cost.
CREATE OR REPLACE FUNCTION public.crew_usage_summary(p_days integer DEFAULT 30, p_tz text DEFAULT 'UTC')
RETURNS TABLE (day date, agent_id uuid, runs bigint, input_tokens bigint, output_tokens bigint, cache_read_tokens bigint, cache_write_tokens bigint, cost_usd numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_tz text := coalesce(nullif(btrim(p_tz), ''), 'UTC'); v_days integer := greatest(1, least(coalesce(p_days, 30), 120)); v_from date;
BEGIN
  IF NOT public.crew_is_company_owner() THEN RAISE EXCEPTION 'only the owner can read token usage'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = v_tz) THEN v_tz := 'UTC'; END IF;
  v_from := (now() AT TIME ZONE v_tz)::date - (v_days - 1);
  RETURN QUERY
  SELECT (u.created_at AT TIME ZONE v_tz)::date AS d, u.agent_id, count(*)::bigint, sum(u.input_tokens)::bigint, sum(u.output_tokens)::bigint,
         sum(u.cache_read_tokens)::bigint, sum(u.cache_write_tokens)::bigint, sum(u.cost_usd)
  FROM public.crew_run_usage u
  WHERE (u.created_at AT TIME ZONE v_tz)::date >= v_from
  GROUP BY 1, 2
  ORDER BY 1 DESC, 2;
END $f$;
REVOKE ALL ON FUNCTION public.crew_usage_summary(integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_usage_summary(integer, text) TO authenticated;
