DO $c$ BEGIN IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-rewake-unread'; END IF; END $c$;
DROP FUNCTION IF EXISTS public.crew_rewake_unread();
