-- Run after 20261510000000_crew_claude_accounts.sql, inside something that rolls back (the block ends with an exception that carries the result).
DO $t$
DECLARE o text := ''; a1 uuid; a2 uuid; cfo uuid; ed uuid; r jsonb; t jsonb;
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo'; SELECT id INTO ed FROM public.crew_agents WHERE slug = 'controller';
  a1 := public.crew_add_claude_account('Main', 'main'); a2 := public.crew_add_claude_account('Second', 'second');
  o := o || 'two_accounts=' || ((public.crew_claude_accounts_status() -> 'accounts') @> '[{"profile":"main"}]'::jsonb AND jsonb_array_length(public.crew_claude_accounts_status() -> 'accounts') = 2) || '; ';
  BEGIN PERFORM public.crew_add_claude_account('Main', 'other'); o := o || 'FAIL_dup; '; EXCEPTION WHEN OTHERS THEN o := o || 'duplicate_refused=' || (SQLERRM LIKE '%already exists%') || '; '; END;
  BEGIN PERFORM public.crew_add_claude_account('Bad', 'Bad Key!'); o := o || 'FAIL_badkey; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_key_refused=true; '; END;
  -- nothing chosen: the PC's normal login (account null)
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'wake one', 'owner');
  t := (SELECT e FROM jsonb_array_elements(public.crew_claim_wakes(cfo, 3)) e WHERE e ->> 'slug' = 'controller' LIMIT 1);
  o := o || 'default_is_null=' || ((t -> 'account') = 'null'::jsonb) || '; ';
  -- switch everyone to Second (it must be signed in first: the daemon reports that)
  PERFORM public.crew_claude_sync(cfo, '[{"profile":"second","signed_in":true,"email":"x@y.co"},{"profile":"main","signed_in":true}]'::jsonb);
  PERFORM public.crew_use_claude_account(a2);
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'wake two', 'owner');
  t := (SELECT e FROM jsonb_array_elements(public.crew_claim_wakes(cfo, 3)) e WHERE e ->> 'slug' = 'controller' LIMIT 1);
  o := o || 'active_applies=' || ((t ->> 'account') = 'second') || '; ';
  -- one agent on Main, the rest follow
  PERFORM public.crew_set_agent_claude_account(ed, a1);
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'wake three', 'owner'), (cfo, 'wake three', 'owner');
  r := public.crew_claim_wakes(cfo, 6);
  o := o || 'agent_override=' || (((SELECT e ->> 'account' FROM jsonb_array_elements(r) e WHERE e ->> 'slug' = 'controller' LIMIT 1) = 'main') AND ((SELECT e ->> 'account' FROM jsonb_array_elements(r) e WHERE e ->> 'slug' = 'cfo' LIMIT 1) = 'second')) || '; ';
  -- removing an account falls back, never breaks
  PERFORM public.crew_remove_claude_account(a2);
  o := o || 'removed_falls_back=' || ((public.crew_claude_accounts_status() -> 'active') = 'null'::jsonb) || '; ';
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
