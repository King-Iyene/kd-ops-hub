-- Rolls back 20261509: the monthly and quarterly scan, and the brief gate as it was in 20261507 (daily and weekly only).
DO $$ BEGIN PERFORM cron.unschedule('crew_periodic_scan'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DROP FUNCTION IF EXISTS public.crew_periodic_scan();
CREATE OR REPLACE FUNCTION public.crew_brief_needs_review() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_hale uuid; v_missing text;
BEGIN
  IF NEW.kind <> 'brief' OR NOT NEW.to_owner OR NEW.from_agent IS NULL THEN RETURN NEW; END IF;
  SELECT id INTO v_hale FROM public.crew_agents WHERE role = 'cfo' AND active LIMIT 1;
  IF NEW.from_agent IS DISTINCT FROM v_hale THEN RETURN NEW; END IF;
  IF NEW.body !~* '^\s*(DAILY BRIEFING|WEEKLY REPORT)' THEN RETURN NEW; END IF;
  SELECT string_agg(split_part(a.name, ' ', 1), ', ' ORDER BY a.name) INTO v_missing
    FROM public.crew_agents a
   WHERE a.reports_to = v_hale AND a.active AND position(lower(split_part(a.name, ' ', 1)) IN lower(NEW.body)) = 0;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Situational Review first: this report says nothing about % (your direct reports). Get each one''s status (op message, or what they already reported in your inbox), reconcile it with the real records, then write the report with a line for each of them; if you have no status for someone, say "no report, status unknown".', v_missing;
  END IF;
  RETURN NEW;
END $f$;
