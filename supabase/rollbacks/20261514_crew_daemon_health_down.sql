-- Rolls back 20261514: the daemon health report and its table.
DROP FUNCTION IF EXISTS public.crew_daemon_health_status(), public.crew_daemon_report(uuid, text, text, timestamptz, jsonb);
DROP TABLE IF EXISTS public.crew_daemon_health;
