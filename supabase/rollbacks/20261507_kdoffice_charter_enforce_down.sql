-- Rolls back 20261507000000_kdoffice_charter_enforce.sql: the briefing gate, the fan-out cap, the cadence scan.
-- The "the CFO" wording rewrite is NOT reversed (it is recorded in the knowledge topic "charter-log"; the shared charter paragraph still says what "the CFO" means).
DO $$ BEGIN PERFORM cron.unschedule('crew_charter_scan'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DROP FUNCTION IF EXISTS public.crew_charter_scan();
DROP FUNCTION IF EXISTS public.crew_wake_waiting(text);
DROP TRIGGER IF EXISTS crew_brief_needs_review ON public.crew_messages;
DROP FUNCTION IF EXISTS public.crew_brief_needs_review();
-- crew_wake as it was in 20261462 (no cap)
CREATE OR REPLACE FUNCTION public.crew_wake(p_agent uuid, p_target uuid, p_reason text, p_depth integer DEFAULT 0) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE me public.crew_agents; tgt public.crew_agents;
BEGIN
  SELECT * INTO me FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO tgt FROM public.crew_agents WHERE id = p_target AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'that person is not on the team'; END IF;
  IF p_agent = p_target THEN RAISE EXCEPTION 'you cannot wake yourself'; END IF;
  IF NOT (public.crew_is_boss_of(p_agent, p_target) OR public.crew_is_boss_of(p_target, p_agent)) THEN
    RAISE EXCEPTION 'you can wake your own manager or someone who reports to you; for anyone else, write to your manager and they will wake them';
  END IF;
  RETURN public.crew_enqueue_wake(p_target, 'Woken by ' || me.name || ' (' || me.title || '): ' || p_reason, 'agent', p_agent, p_depth + 1);
END $$;
REVOKE ALL ON FUNCTION public.crew_wake(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_wake(uuid, uuid, text, integer) TO service_role;
