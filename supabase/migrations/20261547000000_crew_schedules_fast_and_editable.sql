-- The Schedules screen timed out: crew_schedules() looked up the last run of every job separately, and cron.job_run_details holds ~760,000 rows with no index to help (45 jobs x 3 lookups = a full scan each time).
-- This replaces it with ONE pass over the last 8 days (about 0.8 s), and lets the owner change a schedule or switch a job off or on.
--
-- Editing rules (crew_set_schedule):
--   * owner only
--   * only the agents' own jobs (names starting crew or agent). Payroll, payments, reconciliation, retention and the rest stay changeable in code only.
--   * the schedule must be five cron fields (digits, * / , -); pg_cron checks it again
--   * a job may not be made to run more often than every 5 minutes, unless it already ran that often (it may be kept or slowed down)
--   * every change is written to crew_schedule_log (who, which job, before, after)
-- Rollback: supabase/rollbacks/20261547_crew_schedules_fast_and_editable_down.sql

DROP FUNCTION IF EXISTS public.crew_schedules();
CREATE FUNCTION public.crew_schedules()
RETURNS TABLE (jobid bigint, jobname text, schedule text, active boolean, last_run timestamptz, last_status text, last_message text, editable boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can read the schedules'; END IF;
  RETURN QUERY EXECUTE $q$
    SELECT j.jobid::bigint, j.jobname::text, j.schedule::text, j.active, r.start_time, r.status::text, r.msg,
           (j.jobname ~ '^(crew|agent)')
      FROM cron.job j
      LEFT JOIN (SELECT DISTINCT ON (d.jobid) d.jobid, d.start_time, d.status, left(d.return_message, 200) AS msg
                   FROM cron.job_run_details d WHERE d.start_time > now() - interval '8 days'
                  ORDER BY d.jobid, d.start_time DESC) r ON r.jobid = j.jobid
     ORDER BY j.jobname $q$;
EXCEPTION WHEN undefined_table OR invalid_schema_name OR insufficient_privilege THEN
  RETURN;   -- no scheduler on this database: an empty list, not an error
END $$;
REVOKE ALL ON FUNCTION public.crew_schedules() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_schedules() TO authenticated;

CREATE TABLE IF NOT EXISTS public.crew_schedule_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jobname text NOT NULL,
  old_schedule text,
  new_schedule text,
  old_active boolean,
  new_active boolean,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.crew_schedule_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_schedule_log_owner ON public.crew_schedule_log;
CREATE POLICY crew_schedule_log_owner ON public.crew_schedule_log FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_schedule_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_schedule_log TO authenticated;
GRANT ALL ON public.crew_schedule_log TO service_role;

-- How many minutes apart a cron line fires, judged from its minute field alone (1 = every minute).
CREATE OR REPLACE FUNCTION public.crew_cron_gap_minutes(p_expr text) RETURNS integer
LANGUAGE plpgsql IMMUTABLE SET search_path = public, pg_temp AS $$
DECLARE v_min text := split_part(btrim(p_expr), ' ', 1);
BEGIN
  IF v_min = '*' THEN RETURN 1; END IF;
  IF v_min ~ '^\*/[0-9]+$' THEN RETURN greatest(1, substr(v_min, 3)::int); END IF;
  IF v_min ~ '^[0-9]+-[0-9]+' THEN RETURN 1; END IF;
  IF v_min ~ ',' THEN RETURN greatest(1, 60 / (array_length(string_to_array(v_min, ','), 1))); END IF;
  RETURN 60;
END $$;

CREATE OR REPLACE FUNCTION public.crew_set_schedule(p_jobname text, p_schedule text DEFAULT NULL, p_active boolean DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id bigint; v_old text; v_old_active boolean; v_sched text := nullif(btrim(coalesce(p_schedule, '')), '');
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change a schedule'; END IF;
  IF p_jobname IS NULL OR p_jobname !~ '^(crew|agent)' THEN RAISE EXCEPTION 'this job is not changed from here'; END IF;
  IF v_sched IS NULL AND p_active IS NULL THEN RAISE EXCEPTION 'nothing to change'; END IF;
  EXECUTE 'SELECT jobid, schedule, active FROM cron.job WHERE jobname = $1 LIMIT 1' INTO v_id, v_old, v_old_active USING p_jobname;
  IF v_id IS NULL THEN RAISE EXCEPTION 'no such job'; END IF;
  IF v_sched IS NOT NULL THEN
    IF length(v_sched) > 60 OR v_sched !~ '^[0-9*/,-]+( [0-9*/,-]+){4}$' THEN RAISE EXCEPTION 'a schedule is five fields, for example: 30 8 * * 1-5'; END IF;
    IF public.crew_cron_gap_minutes(v_sched) < 5 AND public.crew_cron_gap_minutes(v_sched) < public.crew_cron_gap_minutes(v_old) THEN
      RAISE EXCEPTION 'a job cannot be made to run more often than every 5 minutes';
    END IF;
  END IF;
  EXECUTE 'SELECT cron.alter_job(job_id := $1, schedule := $2, active := $3)' USING v_id, v_sched, p_active;
  INSERT INTO public.crew_schedule_log (jobname, old_schedule, new_schedule, old_active, new_active, changed_by)
  VALUES (p_jobname, v_old, coalesce(v_sched, v_old), v_old_active, coalesce(p_active, v_old_active), auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.crew_set_schedule(text, text, boolean), public.crew_cron_gap_minutes(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_schedule(text, text, boolean) TO authenticated;
