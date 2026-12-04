-- Back to the version that only accepts a Claude model id. Any agent already set to "auto" is put on its charter model first, so the stored value stays valid.
UPDATE public.crew_agent_private SET model = 'claude-sonnet-5-5', updated_at = now() WHERE model = 'auto';
CREATE OR REPLACE FUNCTION public.crew_set_agent_model(p_agent uuid, p_model text, p_effort text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_model text := btrim(coalesce(p_model, '')); v_effort text := nullif(btrim(coalesce(p_effort, '')), '');
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change an agent''s model'; END IF;
  IF v_model !~ '^claude-[a-z0-9][a-z0-9.-]{1,60}$' THEN RAISE EXCEPTION 'that does not look like a Claude model id (for example claude-sonnet-5-5)'; END IF;
  IF v_effort IS NOT NULL AND v_effort NOT IN ('low', 'medium', 'high', 'xhigh', 'max') THEN RAISE EXCEPTION 'effort must be low, medium, high, xhigh, max or empty'; END IF;
  UPDATE public.crew_agent_private SET model = v_model, effort = v_effort, updated_at = now()
   WHERE agent_id = p_agent AND (model IS DISTINCT FROM v_model OR effort IS DISTINCT FROM v_effort);
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent) THEN RAISE EXCEPTION 'no such agent'; END IF;
END $$;
