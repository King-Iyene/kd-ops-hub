-- Run after 20261511000000_crew_claude_signin.sql, inside something that rolls back (the block ends with an exception that carries the result).
DO $t$
DECLARE o text := ''; a1 uuid; cfo uuid; ed uuid; r jsonb; t jsonb;
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo'; SELECT id INTO ed FROM public.crew_agents WHERE slug = 'controller';
  a1 := public.crew_add_claude_account('NDI Account', 'ndi-account', 'ndi@example.org');
  BEGIN PERFORM public.crew_add_claude_account('Bad mail', 'bad-mail', 'not an email'); o := o || 'FAIL_bad_email; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_email_refused=true; '; END;
  -- not signed in: cannot be switched to (this was the bug)
  BEGIN PERFORM public.crew_use_claude_account(a1); o := o || 'FAIL_switched_unsigned; '; EXCEPTION WHEN OTHERS THEN o := o || 'unsigned_refused=' || (SQLERRM LIKE '%sign this account in first%') || '; '; END;
  -- Sign in pressed: the daemon is told, once, with the email
  -- adding the account already asked for the sign-in (no button needed)
  o := o || 'add_requests_signin=' || ((public.crew_claude_accounts_status() -> 'accounts' -> 0 ->> 'login_pending')::boolean) || '; ';
  PERFORM public.crew_request_claude_login(a1);
  r := public.crew_claude_sync(cfo, '[{"profile":"ndi-account","signed_in":false}]'::jsonb);
  o := o || 'login_request_reaches_daemon=' || ((r -> 'login_requests') @> '[{"profile":"ndi-account","email":"ndi@example.org"}]'::jsonb) || '; ';
  o := o || 'status_says_pending=' || (((public.crew_claude_accounts_status() -> 'accounts' -> 0 ->> 'login_pending')::boolean) AND NOT ((public.crew_claude_accounts_status() -> 'accounts' -> 0 ->> 'signed_in')::boolean)) || '; ';
  -- the daemon reports it signed in: the request is cleared, the state shows, switching works
  r := public.crew_claude_sync(cfo, '[{"profile":"ndi-account","signed_in":true,"email":"ndi@example.org"}]'::jsonb);
  o := o || 'request_cleared=' || (jsonb_array_length(r -> 'login_requests') = 0) || '; ';
  o := o || 'signed_in_shows=' || ((public.crew_claude_accounts_status() -> 'accounts' -> 0 ->> 'signed_in') = 'true' AND (public.crew_claude_accounts_status() -> 'accounts' -> 0 ->> 'signed_in_as') = 'ndi@example.org') || '; ';
  PERFORM public.crew_use_claude_account(a1);
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'wake one', 'owner');
  t := (SELECT e FROM jsonb_array_elements(public.crew_claim_wakes(cfo, 3)) e WHERE e ->> 'slug' = 'controller' LIMIT 1);
  o := o || 'task_gets_account=' || ((t ->> 'account') = 'ndi-account') || '; ';
  o := o || 'wake_records_account=' || ((SELECT account FROM public.crew_wake_queue WHERE agent_id = ed AND reason = 'wake one') = 'ndi-account') || '; ';
  o := o || 'recent_shows_it=' || ((public.crew_claude_accounts_status() -> 'recent' -> 0 ->> 'account') = 'ndi-account') || '; ';
  -- signed out later: tasks fall back to the PC's normal login
  PERFORM public.crew_claude_sync(cfo, '[{"profile":"ndi-account","signed_in":false}]'::jsonb);
  INSERT INTO public.crew_wake_queue (agent_id, reason, source) VALUES (ed, 'wake two', 'owner');
  t := (SELECT e FROM jsonb_array_elements(public.crew_claim_wakes(cfo, 3)) e WHERE e ->> 'slug' = 'controller' LIMIT 1);
  o := o || 'signed_out_records_null=' || ((SELECT account IS NULL FROM public.crew_wake_queue WHERE agent_id = ed AND reason = 'wake two')) || '; ';
  o := o || 'signed_out_falls_back=' || ((t -> 'account') = 'null'::jsonb) || '; ';
  -- only Hale's key may sync
  BEGIN PERFORM public.crew_claude_sync(ed, '[]'::jsonb); o := o || 'FAIL_other_key; '; EXCEPTION WHEN OTHERS THEN o := o || 'only_hale_syncs=' || (SQLERRM LIKE '%CFO key%') || '; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
