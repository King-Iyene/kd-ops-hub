-- Model and thinking effort per agent, set on the dashboard (the KDOffice charter: "fixed per agent, not per task"), and READ by the daemon.
-- Until now the Crew screens showed crew_agent_private.model but the daemon ignored it (it used its own settings file), so the screen could be wrong.
--   * crew_agent_private.effort: low | medium | high | xhigh | max, or NULL = not set (the daemon then uses its default for that agent, and sets none for Haiku).
--   * the charter's tiers are seeded: Hale and Arthur Sonnet/high, Charles, Charlotte, Amelia, Henry Sonnet/medium (standard), Edmund and Margaret Haiku (no effort).
--   * crew_set_agent_model(agent, model, effort): the owner only. The model must look like a Claude model id.
--   * crew_claim_wakes hands each task its agent's model and effort, so the daemon runs exactly what the dashboard shows.
-- Rollback: supabase/rollbacks/20261508_crew_model_per_agent_down.sql

ALTER TABLE public.crew_agent_private ADD COLUMN IF NOT EXISTS effort text;
ALTER TABLE public.crew_agent_private DROP CONSTRAINT IF EXISTS crew_agent_private_effort_check;
ALTER TABLE public.crew_agent_private ADD CONSTRAINT crew_agent_private_effort_check CHECK (effort IS NULL OR effort IN ('low', 'medium', 'high', 'xhigh', 'max'));

-- the charter's tiers (only where the agent is active; a later change on the dashboard is the owner's and is never overwritten by this migration being re-run:
-- it only fills an effort that is still unset and a model that is still the old default)
UPDATE public.crew_agent_private p SET effort = v.e, updated_at = now()
  FROM (VALUES ('cfo', 'high'), ('engineering_head', 'high'), ('finance_head', 'medium'), ('marketing_head', 'medium'), ('ndi_head', 'medium'), ('ops_head', 'medium')) AS v(s, e)
  JOIN public.crew_agents a ON a.slug = v.s
 WHERE p.agent_id = a.id AND p.effort IS NULL;
-- Hale was first seeded on the old Opus value; the charter puts him on Sonnet (where the live database already has him, so this changes nothing there)
UPDATE public.crew_agent_private p SET model = 'claude-sonnet-5-5', updated_at = now()
  FROM public.crew_agents a WHERE p.agent_id = a.id AND a.slug IN ('cfo', 'engineering_head') AND p.model = 'claude-opus-4-8';
UPDATE public.crew_agent_private p SET model = 'claude-haiku-5-5', updated_at = now()
  FROM public.crew_agents a
 WHERE p.agent_id = a.id AND a.slug IN ('controller', 'people_head') AND p.model = 'claude-sonnet-5-5';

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
REVOKE ALL ON FUNCTION public.crew_set_agent_model(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_agent_model(uuid, text, text) TO authenticated;

-- crew_claim_wakes as it was (20261464), plus each task carries its agent's model and effort
CREATE OR REPLACE FUNCTION public.crew_claim_wakes(p_agent uuid, p_max integer DEFAULT 6) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can collect the waiting tasks'; END IF;
  WITH c AS (
    UPDATE public.crew_wake_queue q SET status = 'fired', fired_at = now(), attempts = q.attempts + 1
    WHERE q.id IN (SELECT w.id FROM public.crew_wake_queue w WHERE w.status = 'pending' AND w.attempts < 4 ORDER BY (w.source = 'owner') DESC, w.created_at LIMIT greatest(1, least(p_max, 12)) FOR UPDATE SKIP LOCKED)
    RETURNING q.id, q.agent_id, q.reason, q.depth, q.source
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', a.slug, 'name', a.name, 'role', a.role, 'reason', c.reason, 'depth', c.depth, 'source', c.source,
                                               'model', p.model, 'effort', p.effort)), '[]'::jsonb)
    INTO v FROM c JOIN public.crew_agents a ON a.id = c.agent_id LEFT JOIN public.crew_agent_private p ON p.agent_id = a.id;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.crew_claim_wakes(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_claim_wakes(uuid, integer) TO service_role;
