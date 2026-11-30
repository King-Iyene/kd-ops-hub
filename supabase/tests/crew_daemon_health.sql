-- Run after 20261514000000_crew_daemon_health.sql, inside something that rolls back (the block ends with an exception that carries the result).
DO $t$
DECLARE o text := ''; cfo uuid; ed uuid; r jsonb;
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo'; SELECT id INTO ed FROM public.crew_agents WHERE slug = 'controller';
  o := o || 'nothing_reported_yet=' || ((public.crew_daemon_health_status() ->> 'reported') = 'false') || '; ';
  PERFORM public.crew_daemon_report(cfo, 'abc1234567890', 'KING-PC', now() - interval '1 hour', '{"cfo":"ok","finance_head":"rejected","controller":"missing"}'::jsonb);
  r := public.crew_daemon_health_status();
  o := o || 'reported=' || ((r ->> 'reported') = 'true' AND (r ->> 'commit') = 'abc123456789' AND (r ->> 'host') = 'KING-PC') || '; ';
  o := o || 'fresh=' || ((r ->> 'seconds_ago')::integer < 5) || '; ';
  o := o || 'states=' || ((SELECT e ->> 'state' FROM jsonb_array_elements(r -> 'agents') e WHERE e ->> 'slug' = 'finance_head') = 'rejected'
     AND (SELECT e ->> 'state' FROM jsonb_array_elements(r -> 'agents') e WHERE e ->> 'slug' = 'cfo') = 'ok'
     AND (SELECT e ->> 'state' FROM jsonb_array_elements(r -> 'agents') e WHERE e ->> 'slug' = 'ops_head') = 'unknown') || '; ';
  -- problems in plain words, and the Claude limit (it counts only until it resets)
  PERFORM public.crew_daemon_report(cfo, 'def', 'KING-PC', now(), '{"cfo":"ok"}'::jsonb, '[{"at":"2026-11-30T20:00:00Z","kind":"limit","text":"hale: usage limit reached"}]'::jsonb,
    jsonb_build_object('at', now(), 'resets_at', now() + interval '2 hours', 'text', 'usage limit reached'));
  r := public.crew_daemon_health_status();
  o := o || 'events_shown=' || ((r -> 'events' -> 0 ->> 'kind') = 'limit') || '; ';
  o := o || 'limit_active=' || ((r -> 'limit' ->> 'text') = 'usage limit reached') || '; ';
  PERFORM public.crew_daemon_report(cfo, 'def', 'KING-PC', now(), '{"cfo":"ok"}'::jsonb, '[]'::jsonb, jsonb_build_object('at', now() - interval '5 hours', 'resets_at', now() - interval '1 hour', 'text', 'old'));
  o := o || 'limit_over_after_reset=' || ((public.crew_daemon_health_status() -> 'limit') = 'null'::jsonb) || '; ';
  -- two PCs reporting within 15 minutes are both listed
  PERFORM public.crew_daemon_report(cfo, 'def', 'KING-PC', now(), '{"cfo":"ok"}'::jsonb);
  PERFORM public.crew_daemon_report(cfo, 'def', 'LAPTOP-2', now(), '{"cfo":"ok"}'::jsonb);
  o := o || 'two_pcs_seen=' || (jsonb_array_length(public.crew_daemon_health_status() -> 'pcs') = 2) || '; ';
  -- the queue's health is part of the status
  INSERT INTO public.crew_wake_queue (agent_id, reason, source, created_at) VALUES (ed, 'old waiting wake', 'owner', now() - interval '30 minutes');
  o := o || 'queue_stuck_seen=' || (((public.crew_daemon_health_status() -> 'queue' ->> 'waiting')::integer >= 1) AND ((public.crew_daemon_health_status() -> 'queue' ->> 'oldest_minutes')::integer >= 29)) || '; ';
  PERFORM public.crew_daemon_report(cfo, 'def', 'KING-PC', now(), '{"cfo":"ok"}'::jsonb);
  o := o || 'one_row_updated=' || ((SELECT count(*) FROM public.crew_daemon_health) = 1) || '; ';
  BEGIN PERFORM public.crew_daemon_report(ed, 'x', 'y', now(), '{}'::jsonb); o := o || 'FAIL_other_key; '; EXCEPTION WHEN OTHERS THEN o := o || 'only_hale_reports=' || (SQLERRM LIKE '%CFO key%') || '; '; END;
  BEGIN PERFORM public.crew_daemon_report(cfo, 'x', 'y', now(), '[1]'::jsonb); o := o || 'FAIL_bad_shape; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_shape_refused=true; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
