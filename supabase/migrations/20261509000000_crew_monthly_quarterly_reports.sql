-- Hale's reporting rhythm is daily, weekly, monthly and quarterly (the owner's choice; the daily and weekly are 20261507). This adds the other two,
-- woken by the same rules as every event wake (only while event watching is on and, if so chosen, while the owner is online; the same daily caps).
--   * MONTHLY REPORT: from the 1st to the 5th of the month (Lagos), once per 25 days.
--   * QUARTERLY REPORT: from the 1st to the 7th of January, April, July and October (Lagos), once per 80 days.
-- Both are Situational-Review reports like the weekly one: the database refuses one that says nothing about any of his direct reports (20261507).
-- Rollback: supabase/rollbacks/20261509_crew_monthly_quarterly_reports_down.sql
CREATE OR REPLACE FUNCTION public.crew_periodic_scan() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.crew_settings; v_now timestamptz := now(); v_lagos timestamp := (now() AT TIME ZONE 'Africa/Lagos'); v_day integer := extract(day FROM (now() AT TIME ZONE 'Africa/Lagos'))::integer;
        v_month integer := extract(month FROM (now() AT TIME ZONE 'Africa/Lagos'))::integer; woken text[] := '{}';
BEGIN
  SELECT * INTO s FROM public.crew_settings WHERE id;
  IF NOT FOUND OR NOT s.watch_events THEN RETURN jsonb_build_object('skipped', 'event watching is off'); END IF;
  IF s.watch_only_online AND (s.owner_seen_at IS NULL OR s.owner_seen_at < v_now - interval '10 minutes') THEN RETURN jsonb_build_object('skipped', 'the owner is offline'); END IF;

  IF v_month IN (1, 4, 7, 10) AND v_day <= 7 AND NOT public.crew_wake_waiting('cfo')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%QUARTERLY REPORT:%' AND q.created_at > v_now - interval '80 days')
     AND public.crew_event_wake('cfo', 'QUARTERLY REPORT: do your Situational Review first (status from Charles, Charlotte, Amelia, Henry and Arthur; reconcile with the real records; say plainly what is missing or stale). Then send the owner the quarterly report with op message, kind brief, the body starting "QUARTERLY REPORT | <quarter and year>": the quarter against the one before (income, expenses, cash, MRR, clients won and lost), what worked and what did not, the pipeline, engineering and technical debt from Arthur, compliance and tax dates ahead from Charles, the people (mistakes logged, any proposal for a hire or a fire), and your recommendations for the next quarter sized to the cash the company has. One line for each of the five heads (done, found, blocked, or "no report, status unknown"). Plain text, exact numbers, hyphens not em dashes.') THEN
    woken := woken || 'cfo'::text;
  END IF;
  IF v_day <= 5 AND NOT ('cfo' = ANY (woken)) AND NOT public.crew_wake_waiting('cfo')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%MONTHLY REPORT:%' AND q.created_at > v_now - interval '25 days')
     AND public.crew_event_wake('cfo', 'MONTHLY REPORT: do your Situational Review first (status from Charles, Charlotte, Amelia, Henry and Arthur; reconcile with the real records; say plainly what is missing or stale). Then send the owner the monthly report with op message, kind brief, the body starting "MONTHLY REPORT | <month and year>": the month against the one before (income, expenses, cash, MRR), clients and revenue pipeline, payables and payroll, compliance and tax dates ahead, engineering status from Arthur, open flags, and your recommendations. One line for each of the five heads (done, found, blocked, or "no report, status unknown"). Plain text, exact numbers, hyphens not em dashes, dot-leaders instead of tables for anything payables-shaped.') THEN
    woken := woken || 'cfo'::text;
  END IF;
  RETURN jsonb_build_object('woken', woken);
END $$;
REVOKE ALL ON FUNCTION public.crew_periodic_scan() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN PERFORM cron.unschedule('crew_periodic_scan'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('crew_periodic_scan', '*/5 * * * *', $$SELECT public.crew_periodic_scan()$$);

-- the brief gate (20261507) also guards these two
CREATE OR REPLACE FUNCTION public.crew_brief_needs_review() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_hale uuid; v_missing text;
BEGIN
  IF NEW.kind <> 'brief' OR NOT NEW.to_owner OR NEW.from_agent IS NULL THEN RETURN NEW; END IF;
  SELECT id INTO v_hale FROM public.crew_agents WHERE role = 'cfo' AND active LIMIT 1;
  IF NEW.from_agent IS DISTINCT FROM v_hale THEN RETURN NEW; END IF;
  IF NEW.body !~* '^\s*(DAILY BRIEFING|WEEKLY REPORT|MONTHLY REPORT|QUARTERLY REPORT)' THEN RETURN NEW; END IF;
  SELECT string_agg(split_part(a.name, ' ', 1), ', ' ORDER BY a.name) INTO v_missing
    FROM public.crew_agents a
   WHERE a.reports_to = v_hale AND a.active AND position(lower(split_part(a.name, ' ', 1)) IN lower(NEW.body)) = 0;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Situational Review first: this report says nothing about % (your direct reports). Get each one''s status (op message, or what they already reported in your inbox), reconcile it with the real records, then write the report with a line for each of them; if you have no status for someone, say "no report, status unknown".', v_missing;
  END IF;
  RETURN NEW;
END $f$;
