-- "Auto" model: an agent can be set to Auto, and the daemon then picks the model and effort by the kind of work (a routine sweep or look-up on the light model,
-- a chat reply quick, root-cause work on the deep model when one is configured). Until now the model had to look like a Claude id; "auto" is the one other value allowed.
-- Additive: only the validation in crew_set_agent_model changes. Safe to run twice.
CREATE OR REPLACE FUNCTION public.crew_set_agent_model(p_agent uuid, p_model text, p_effort text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_model text := btrim(coalesce(p_model, '')); v_effort text := nullif(btrim(coalesce(p_effort, '')), '');
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change an agent''s model'; END IF;
  IF v_model <> 'auto' AND v_model !~ '^claude-[a-z0-9][a-z0-9.-]{1,60}$' THEN RAISE EXCEPTION 'that does not look like a Claude model id (for example claude-sonnet-5-5), or auto'; END IF;
  IF v_effort IS NOT NULL AND v_effort NOT IN ('low', 'medium', 'high', 'xhigh', 'max') THEN RAISE EXCEPTION 'effort must be low, medium, high, xhigh, max or empty'; END IF;
  UPDATE public.crew_agent_private SET model = v_model, effort = v_effort, updated_at = now()
   WHERE agent_id = p_agent AND (model IS DISTINCT FROM v_model OR effort IS DISTINCT FROM v_effort);
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent) THEN RAISE EXCEPTION 'no such agent'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.crew_set_agent_model(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_agent_model(uuid, text, text) TO authenticated;
