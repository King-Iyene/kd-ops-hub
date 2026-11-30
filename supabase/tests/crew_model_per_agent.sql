-- Run after 20261508000000_crew_model_per_agent.sql, inside something that rolls back (the block ends with an exception that carries the result).
DO $t$
DECLARE o text := ''; ed uuid; cfo uuid; r jsonb; t jsonb;
BEGIN
  SELECT id INTO ed FROM public.crew_agents WHERE slug = 'controller';
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo';
  o := o || 'tiers_seeded=' || ((SELECT count(*) FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.active AND
     ((a.slug IN ('cfo', 'engineering_head') AND p.model = 'claude-sonnet-5-5' AND p.effort = 'high')
      OR (a.slug IN ('finance_head', 'marketing_head', 'ndi_head', 'ops_head') AND p.model = 'claude-sonnet-5-5' AND p.effort = 'medium')
      OR (a.slug IN ('controller', 'people_head') AND p.model = 'claude-haiku-5-5' AND p.effort IS NULL))) = 8) || '; ';
  -- the owner sets a model; the wakes carry it
  PERFORM public.crew_set_agent_model(ed, 'claude-sonnet-5-5', 'low');
  o := o || 'set_ok=' || ((SELECT model || '/' || effort FROM public.crew_agent_private WHERE agent_id = ed) = 'claude-sonnet-5-5/low') || '; ';
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'test wake', 'owner');
  r := public.crew_claim_wakes(cfo, 3);
  t := (SELECT e FROM jsonb_array_elements(r) e WHERE e ->> 'slug' = 'controller' LIMIT 1);
  o := o || 'wake_carries_model_and_effort=' || ((t ->> 'model') = 'claude-sonnet-5-5' AND (t ->> 'effort') = 'low') || '; ';
  PERFORM public.crew_set_agent_model(ed, 'claude-haiku-5-5', '');
  o := o || 'empty_effort_means_null=' || ((SELECT effort IS NULL FROM public.crew_agent_private WHERE agent_id = ed)) || '; ';
  BEGIN PERFORM public.crew_set_agent_model(ed, 'gpt-4', 'low'); o := o || 'FAIL_bad_model; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_model_refused=' || (SQLERRM LIKE '%Claude model id%') || '; '; END;
  BEGIN PERFORM public.crew_set_agent_model(ed, 'claude-haiku-5-5', 'turbo'); o := o || 'FAIL_bad_effort; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_effort_refused=' || (SQLERRM LIKE '%effort must be%') || '; '; END;
  BEGIN PERFORM public.crew_set_agent_model(gen_random_uuid(), 'claude-haiku-5-5', NULL); o := o || 'FAIL_no_agent; '; EXCEPTION WHEN OTHERS THEN o := o || 'unknown_agent_refused=' || (SQLERRM LIKE '%no such agent%') || '; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
