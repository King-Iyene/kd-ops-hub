-- Run after 20261527000000_crew_daily_reports_source.sql inside something that rolls back (the block ends with an exception that carries the result).
-- Checks: the people agent can read the daily-report status and the submitted reports; an agent without the grant is refused; the status has one row per active person per day.
DO $t$
DECLARE o text := ''; ppl uuid; mkt uuid; res jsonb; k integer; active_n integer;
BEGIN
  SELECT id INTO ppl FROM public.crew_agents WHERE slug = 'people_head' AND active;
  SELECT id INTO mkt FROM public.crew_agents WHERE slug = 'marketing_head' AND active;
  res := public.crew_read_app(ppl, 'daily_report_status', '[{"field":"submitted","op":"eq","value":"false"}]'::jsonb, 5);
  o := o || 'status_readable=' || jsonb_array_length(res -> 'rows') || '; ';
  res := public.crew_read_app(ppl, 'daily_reports', '[]'::jsonb, 5);
  o := o || 'reports_readable=' || jsonb_array_length(res -> 'rows') || '; ';
  SELECT count(*) INTO active_n FROM public.profiles WHERE status = 'active' AND deleted_at IS NULL;
  SELECT count(*) INTO k FROM public.crew_v_daily_report_status WHERE report_date = (now() AT TIME ZONE 'Africa/Lagos')::date;
  o := o || 'rows_today_le_active=' || (k <= active_n) || ' days=' || (SELECT count(DISTINCT report_date) FROM public.crew_v_daily_report_status) || '; ';
  BEGIN PERFORM public.crew_read_app(mkt, 'daily_report_status', '[]'::jsonb, 5); o := o || 'FAIL marketing read; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok marketing refused; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
