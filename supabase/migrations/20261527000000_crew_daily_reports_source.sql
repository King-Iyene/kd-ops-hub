-- Crew: the DAILY REPORTS are now a read-only source. The agents kept saying they could not see who submitted the daily report (the data lives in the Task module,
-- tm_table_records, which no crew source covered), and asked the owner to allow raw Supabase SQL for them, which is not how the crew gets data.
-- Two read-only views (no report text, only who/when) and two sources:
--   daily_reports        one row per submitted report: its date, who wrote it, when it was sent
--   daily_report_status  one row per ACTIVE staff member per day for the last 14 days: submitted true/false (weekends included: judge them with the weekday column and leave_requests)
-- Granted (added only, never removed) to the people, engineering, ops and Chief-of-Staff agents.
CREATE OR REPLACE VIEW public.crew_v_daily_reports AS
SELECT r.id,
       t.name AS table_name,
       CASE WHEN left(r.data ->> t.report_date_field, 10) ~ '^\d{4}-\d{2}-\d{2}$' THEN left(r.data ->> t.report_date_field, 10)::date END AS report_date,
       r.created_by AS author_id,
       p.full_name AS author_name,
       r.created_at AS submitted_at,
       r.updated_at
  FROM public.tm_table_records r
  JOIN public.tm_tables t ON t.id = r.table_id AND t.report_date_field IS NOT NULL
  LEFT JOIN public.profiles p ON p.id = r.created_by;

CREATE OR REPLACE VIEW public.crew_v_daily_report_status AS
SELECT d.day AS report_date,
       to_char(d.day, 'Dy') AS weekday,
       p.id AS person_id,
       p.full_name,
       p.job_title,
       (count(r.id) > 0) AS submitted,
       min(r.submitted_at) AS first_submitted_at
  FROM (SELECT g::date AS day FROM generate_series((now() AT TIME ZONE 'Africa/Lagos')::date - 13, (now() AT TIME ZONE 'Africa/Lagos')::date, interval '1 day') g) d
 CROSS JOIN public.profiles p
  LEFT JOIN public.crew_v_daily_reports r ON r.author_id = p.id AND r.report_date = d.day
 WHERE p.status = 'active' AND p.deleted_at IS NULL AND (p.start_date IS NULL OR p.start_date <= d.day)
 GROUP BY d.day, p.id, p.full_name, p.job_title;

REVOKE ALL ON public.crew_v_daily_reports, public.crew_v_daily_report_status FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_v_daily_reports, public.crew_v_daily_report_status TO service_role;

INSERT INTO public.crew_app_sources (name, relation, columns, description) VALUES
  ('daily_reports', 'public.crew_v_daily_reports', ARRAY['id','table_name','report_date','author_id','author_name','submitted_at','updated_at'], 'Daily reports that were submitted: the date, who wrote it and when (not the text)'),
  ('daily_report_status', 'public.crew_v_daily_report_status', ARRAY['report_date','weekday','person_id','full_name','job_title','submitted','first_submitted_at'], 'Every ACTIVE staff member for each of the last 14 days (Lagos dates): did they submit the daily report (submitted = true/false). Check weekends and leave before chasing anyone')
ON CONFLICT (name) DO UPDATE SET relation = EXCLUDED.relation, columns = EXCLUDED.columns, description = EXCLUDED.description;

UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array(SELECT DISTINCT unnest(coalesce(p.allowed_sources, '{}'::text[]) || ARRAY['daily_reports','daily_report_status']) ORDER BY 1))
  FROM public.crew_agents a
 WHERE p.agent_id = a.id AND a.slug IN ('cfo','people_head','engineering_head','ops_head');
