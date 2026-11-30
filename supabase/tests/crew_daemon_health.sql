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
  PERFORM public.crew_daemon_report(cfo, 'def', 'KING-PC', now(), '{"cfo":"ok"}'::jsonb);
  o := o || 'one_row_updated=' || ((SELECT count(*) FROM public.crew_daemon_health) = 1) || '; ';
  BEGIN PERFORM public.crew_daemon_report(ed, 'x', 'y', now(), '{}'::jsonb); o := o || 'FAIL_other_key; '; EXCEPTION WHEN OTHERS THEN o := o || 'only_hale_reports=' || (SQLERRM LIKE '%CFO key%') || '; '; END;
  BEGIN PERFORM public.crew_daemon_report(cfo, 'x', 'y', now(), '[1]'::jsonb); o := o || 'FAIL_bad_shape; '; EXCEPTION WHEN OTHERS THEN o := o || 'bad_shape_refused=true; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
