-- Limits on what the AI executives may spend, set by the owner and enforced in the database (like pausing an agent), so every way of waking an
-- agent is covered at once: the owner's messages, other agents, events, meetings.
--   * a daily TOKEN budget for the whole team (input + output + cache-write tokens, not cache reads), counted over the owner's local day;
--   * a daily cap on how many runs one agent starts (the per-agent override is crew_agent_private.max_runs_per_day, null = the default here).
-- Past 100% of the budget nothing starts on its own (agent and event wakes are dropped); the owner's own messages still go through until 125%.
-- Every dropped wake is written to crew_limit_hits (at most one row per agent per hour) so the owner can see what was held back.

CREATE TABLE IF NOT EXISTS public.crew_limits (
  id                   boolean PRIMARY KEY DEFAULT true CHECK (id),
  daily_token_budget   bigint  NOT NULL DEFAULT 4000000 CHECK (daily_token_budget BETWEEN 10000 AND 1000000000000),
  warn_percent         integer NOT NULL DEFAULT 80 CHECK (warn_percent BETWEEN 1 AND 99),
  per_agent_daily_runs integer NOT NULL DEFAULT 12 CHECK (per_agent_daily_runs BETWEEN 1 AND 1000),
  enabled              boolean NOT NULL DEFAULT true,
  timezone             text    NOT NULL DEFAULT 'Africa/Lagos',
  updated_at           timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.crew_limits (id) VALUES (true) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.crew_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_limits_owner_read ON public.crew_limits;
CREATE POLICY crew_limits_owner_read ON public.crew_limits FOR SELECT TO authenticated USING (public.crew_is_company_owner());
REVOKE ALL ON TABLE public.crew_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.crew_limits TO authenticated;
GRANT ALL ON TABLE public.crew_limits TO service_role;

CREATE TABLE IF NOT EXISTS public.crew_limit_hits (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id  uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  reason    text NOT NULL CHECK (reason IN ('agent_runs', 'budget', 'budget_hard')),
  source    text NOT NULL,
  detail    text NOT NULL DEFAULT '',
  at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_limit_hits_agent_idx ON public.crew_limit_hits (agent_id, at DESC);
CREATE INDEX IF NOT EXISTS crew_limit_hits_at_idx ON public.crew_limit_hits (at DESC);
ALTER TABLE public.crew_limit_hits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_limit_hits_owner_read ON public.crew_limit_hits;
CREATE POLICY crew_limit_hits_owner_read ON public.crew_limit_hits FOR SELECT TO authenticated USING (public.crew_is_company_owner());
REVOKE ALL ON TABLE public.crew_limit_hits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.crew_limit_hits TO authenticated;
GRANT ALL ON TABLE public.crew_limit_hits TO service_role;

-- the Chief Financial Officer works more than the rest: 20 runs a day unless the owner already chose a number
UPDATE public.crew_agent_private SET max_runs_per_day = 20
 WHERE max_runs_per_day IS NULL AND agent_id IN (SELECT id FROM public.crew_agents WHERE slug = 'cfo');

-- helpers (internal) ---------------------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_limits_day_start(p_tz text) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$ SELECT date_trunc('day', now() AT TIME ZONE p_tz) AT TIME ZONE p_tz $$;

-- tokens that count against the budget since a moment: in + out + cache writes (cache reads are cheap and not counted)
CREATE OR REPLACE FUNCTION public.crew_limits_tokens_since(p_since timestamptz) RETURNS bigint
LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce(sum(input_tokens + output_tokens + cache_write_tokens), 0)::bigint FROM public.crew_run_usage WHERE created_at >= p_since
$$;
REVOKE ALL ON FUNCTION public.crew_limits_day_start(text), public.crew_limits_tokens_since(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_limits_day_start(text), public.crew_limits_tokens_since(timestamptz) TO service_role;

-- enforcement: a second BEFORE INSERT trigger beside the pause trigger (crew_enqueue_wake is untouched) -----------------------------------------
CREATE OR REPLACE FUNCTION public.crew_wake_limits() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE l public.crew_limits; v_since timestamptz; v_used bigint; v_runs integer; v_cap integer; v_reason text;
BEGIN
  SELECT * INTO l FROM public.crew_limits WHERE id;
  IF NOT FOUND OR NOT l.enabled THEN RETURN NEW; END IF;
  -- a paused agent is dropped by the pause trigger, quietly: do not log it here as well
  IF EXISTS (SELECT 1 FROM public.crew_agents WHERE id = NEW.agent_id AND paused) THEN RETURN NEW; END IF;
  v_since := public.crew_limits_day_start(l.timezone);
  v_used := public.crew_limits_tokens_since(v_since);
  IF v_used * 4 >= l.daily_token_budget * 5 THEN v_reason := 'budget_hard';                          -- 125%: even the owner's messages wait
  ELSIF v_used >= l.daily_token_budget AND NEW.source <> 'owner' THEN v_reason := 'budget';         -- 100%: nothing starts on its own
  ELSIF NEW.source <> 'owner' THEN
    SELECT p.max_runs_per_day INTO v_cap FROM public.crew_agent_private p WHERE p.agent_id = NEW.agent_id;
    v_cap := coalesce(v_cap, l.per_agent_daily_runs);
    SELECT count(*) INTO v_runs FROM public.crew_runs WHERE agent_id = NEW.agent_id AND started_at >= v_since AND kind <> 'chat';
    IF v_runs >= v_cap THEN v_reason := 'agent_runs'; END IF;
  END IF;
  IF v_reason IS NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_limit_hits WHERE agent_id = NEW.agent_id AND at > now() - interval '1 hour') THEN
    INSERT INTO public.crew_limit_hits (agent_id, reason, source, detail) VALUES (NEW.agent_id, v_reason, NEW.source, left(NEW.reason, 200));
  END IF;
  RETURN NULL;
END $f$;
REVOKE ALL ON FUNCTION public.crew_wake_limits() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS crew_wake_limits ON public.crew_wake_queue;
CREATE TRIGGER crew_wake_limits BEFORE INSERT ON public.crew_wake_queue FOR EACH ROW EXECUTE FUNCTION public.crew_wake_limits();

-- the owner changes the limits (null = leave as it is) ---------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_set_limits(p_budget bigint DEFAULT NULL, p_warn integer DEFAULT NULL, p_runs integer DEFAULT NULL, p_enabled boolean DEFAULT NULL, p_tz text DEFAULT NULL)
RETURNS public.crew_limits
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE l public.crew_limits;
BEGIN
  IF NOT public.crew_is_company_owner() THEN RAISE EXCEPTION 'only the owner can change the limits'; END IF;
  IF p_budget IS NOT NULL AND p_budget NOT BETWEEN 10000 AND 1000000000000 THEN RAISE EXCEPTION 'the daily budget must be between 10,000 and 1,000,000,000,000 tokens'; END IF;
  IF p_warn IS NOT NULL AND p_warn NOT BETWEEN 1 AND 99 THEN RAISE EXCEPTION 'the warning level must be between 1 and 99 percent'; END IF;
  IF p_runs IS NOT NULL AND p_runs NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'runs per agent per day must be between 1 and 1000'; END IF;
  IF p_tz IS NOT NULL AND NOT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = p_tz) THEN RAISE EXCEPTION 'unknown time zone'; END IF;
  UPDATE public.crew_limits SET
    daily_token_budget = coalesce(p_budget, daily_token_budget), warn_percent = coalesce(p_warn, warn_percent),
    per_agent_daily_runs = coalesce(p_runs, per_agent_daily_runs), enabled = coalesce(p_enabled, enabled),
    timezone = coalesce(p_tz, timezone), updated_at = now()
  WHERE id RETURNING * INTO l;
  RETURN l;
END $f$;
REVOKE ALL ON FUNCTION public.crew_set_limits(bigint, integer, integer, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_limits(bigint, integer, integer, boolean, text) TO authenticated;

-- what the screen shows: the limits, today's tokens (counted exactly as the enforcement counts them) and each agent's runs today against its cap
CREATE OR REPLACE FUNCTION public.crew_limits_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE l public.crew_limits; v_since timestamptz;
BEGIN
  IF NOT public.crew_is_company_owner() THEN RAISE EXCEPTION 'only the owner can read the limits'; END IF;
  SELECT * INTO l FROM public.crew_limits WHERE id;
  v_since := public.crew_limits_day_start(l.timezone);
  RETURN jsonb_build_object(
    'daily_token_budget', l.daily_token_budget, 'warn_percent', l.warn_percent, 'per_agent_daily_runs', l.per_agent_daily_runs, 'enabled', l.enabled, 'timezone', l.timezone,
    'day_start', v_since, 'tokens_today', public.crew_limits_tokens_since(v_since),
    'agents', coalesce((
      SELECT jsonb_agg(jsonb_build_object('agent_id', a.id, 'runs_today', (SELECT count(*) FROM public.crew_runs r WHERE r.agent_id = a.id AND r.started_at >= v_since AND r.kind <> 'chat'),
                                          'run_limit', coalesce(p.max_runs_per_day, l.per_agent_daily_runs)) ORDER BY a.name)
      FROM public.crew_agents a LEFT JOIN public.crew_agent_private p ON p.agent_id = a.id WHERE a.active), '[]'::jsonb));
END $f$;
REVOKE ALL ON FUNCTION public.crew_limits_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_limits_status() TO authenticated;
