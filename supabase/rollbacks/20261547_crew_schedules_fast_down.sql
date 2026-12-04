CREATE OR REPLACE FUNCTION public.crew_schedules()
 RETURNS TABLE(jobname text, schedule text, active boolean, last_run timestamp with time zone, last_status text, last_message text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can read the schedules'; END IF;
  RETURN QUERY EXECUTE $q$
    SELECT j.jobname::text, j.schedule::text, j.active,
           (SELECT max(d.start_time) FROM cron.job_run_details d WHERE d.jobid = j.jobid),
           (SELECT d.status::text FROM cron.job_run_details d WHERE d.jobid = j.jobid ORDER BY d.start_time DESC NULLS LAST LIMIT 1),
           (SELECT left(d.return_message, 200) FROM cron.job_run_details d WHERE d.jobid = j.jobid ORDER BY d.start_time DESC NULLS LAST LIMIT 1)
      FROM cron.job j ORDER BY j.jobname $q$;
EXCEPTION WHEN undefined_table OR invalid_schema_name OR insufficient_privilege THEN
  RETURN;
END $function$;
