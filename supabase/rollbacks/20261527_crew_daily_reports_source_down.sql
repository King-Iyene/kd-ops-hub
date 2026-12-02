-- Rollback of 20261527000000_crew_daily_reports_source.sql: the agents can no longer read the daily reports.
UPDATE public.crew_agent_private SET allowed_sources = array_remove(array_remove(allowed_sources, 'daily_reports'), 'daily_report_status');
DELETE FROM public.crew_app_sources WHERE name IN ('daily_reports','daily_report_status');
DROP VIEW IF EXISTS public.crew_v_daily_report_status;
DROP VIEW IF EXISTS public.crew_v_daily_reports;
