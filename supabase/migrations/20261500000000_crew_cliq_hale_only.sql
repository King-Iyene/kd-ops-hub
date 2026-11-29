-- Cliq: only Hale (the CFO agent) posts, and only task and tracking follow-ups. Everyone else asks Hale to post.
-- Critical topics (hiring, firing, decisions, approvals, compliance, legal) never go in a post.
DO $mig$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.crew_cliq_post_text_error(text)'::regprocedure);
  IF d NOT LIKE '%critical matters never go in a post%' THEN
    d := replace(d, E'  RETURN NULL;\nEND $function$', E'  IF t ~* ''\m(hire[ds]?|hiring|fire[ds]?|firing|terminat[a-z]*|dismiss[a-z]*|sack[a-z]*|resign[a-z]*|redundan[a-z]*|lay-?offs?|disciplin[a-z]*|warnings?|approv[a-z]*|reject[a-z]*|decisions?|compliance|legal|lawsuit|investors?|tcc|firs|pension|critical|high[- ]risk|confidential|private)\M'' THEN\n    RETURN ''critical matters never go in a post (hiring, firing, decisions, approvals, compliance, legal, anything high-risk): they stay in the KD Ops Crew inbox'';\n  END IF;\n  RETURN NULL;\nEND $function$');
    EXECUTE d;
  END IF;

  d := pg_get_functiondef('public.crew_cliq_post_reserve(uuid,text,text,text[],uuid,integer)'::regprocedure);
  IF d NOT LIKE '%only Hale%' THEN
    d := replace(d, E'  IF p_kind IS NULL OR p_kind NOT IN (''tracking_followup'', ''announcement'', ''task_followup'') THEN',
      E'  IF a.slug <> ''cfo'' THEN\n    RETURN public.crew_cliq_post_refuse(p_agent, perm.id, p_kind, btrim(coalesce(p_text, '''')), ''only Hale (the CFO) posts in Cliq: send Hale a short message (op message) with the exact simple text and who to tag, and he posts it'');\n  END IF;\n  IF p_kind IS NULL OR p_kind NOT IN (''tracking_followup'', ''task_followup'') THEN');
    d := replace(d, 'kind must be tracking_followup, announcement or task_followup', 'kind must be tracking_followup or task_followup (only task and operations tracking go in Cliq)');
    EXECUTE d;
  END IF;
END $mig$;

CREATE OR REPLACE FUNCTION public.crew_cliq_perm_hale_only() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public','pg_temp' AS $f$
BEGIN
  IF NEW.kind = 'cliq_post' AND NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = NEW.agent_id AND slug = 'cfo') THEN
    RAISE EXCEPTION 'only Hale (the CFO) may post in Cliq: the others send their text to Hale';
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS crew_cliq_perm_hale_only ON public.crew_standing_permissions;
CREATE TRIGGER crew_cliq_perm_hale_only BEFORE INSERT OR UPDATE ON public.crew_standing_permissions FOR EACH ROW EXECUTE FUNCTION public.crew_cliq_perm_hale_only();

-- Henry and Margaret lose their own posting permission; Hale gets one (OFF until the owner switches it on).
DELETE FROM public.crew_standing_permissions p USING public.crew_agents a
 WHERE p.agent_id = a.id AND p.kind = 'cliq_post' AND a.slug IN ('ops_head', 'people_head');
INSERT INTO public.crew_standing_permissions (agent_id, kind, connection_id, enabled, max_posts_per_day, allowed_kinds)
SELECT a.id, 'cliq_post', (SELECT id FROM public.agent_connections WHERE kind = 'cliq' AND name = 'Hale' LIMIT 1), false, 8, ARRAY['task_followup','tracking_followup']
  FROM public.crew_agents a WHERE a.slug = 'cfo'
ON CONFLICT DO NOTHING;
