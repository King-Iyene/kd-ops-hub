-- crew_schedules timed out (HTTP 500): it scanned cron.job_run_details (about
-- 380k rows) three times per job. Read the last run of every job in one pass.
CREATE OR REPLACE FUNCTION public.crew_schedules()
 RETURNS TABLE(jobname text, schedule text, active boolean, last_run timestamp with time zone, last_status text, last_message text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can read the schedules'; END IF;
  RETURN QUERY EXECUTE $q$
    WITH m AS (
      SELECT jobid, max(start_time) AS mx FROM cron.job_run_details GROUP BY jobid
    ), l AS (
      SELECT DISTINCT ON (d.jobid) d.jobid, d.start_time, d.status::text AS status, left(d.return_message, 200) AS msg
        FROM cron.job_run_details d
        JOIN m ON m.jobid = d.jobid AND m.mx = d.start_time
       ORDER BY d.jobid
    )
    SELECT j.jobname::text, j.schedule::text, j.active, l.start_time, l.status, l.msg
      FROM cron.job j LEFT JOIN l ON l.jobid = j.jobid
     ORDER BY j.jobname $q$;
EXCEPTION WHEN undefined_table OR invalid_schema_name OR insufficient_privilege THEN
  RETURN;
END $function$;
