-- crew_event_scan failed every 5 minutes with: malformed array literal: "cfo" (woken := woken || 'cfo' appends an untyped literal to text[]).
-- The daily stand-up wake was queued, then the whole scan rolled back, so last_event_scan_at never advanced and event watching stalled.
-- Fix: same function, every append cast to ::text.
CREATE OR REPLACE FUNCTION public.crew_event_scan() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.crew_settings; v_since timestamptz; v_now timestamptz := now(); n integer; woken text[] := '{}'; r record;
BEGIN
  SELECT * INTO s FROM public.crew_settings WHERE id;
  IF NOT FOUND OR NOT s.watch_events THEN RETURN jsonb_build_object('skipped', 'event watching is off'); END IF;
  IF s.watch_only_online AND (s.owner_seen_at IS NULL OR s.owner_seen_at < v_now - interval '10 minutes') THEN RETURN jsonb_build_object('skipped', 'the owner is offline'); END IF;
  v_since := greatest(coalesce(s.last_event_scan_at, v_now - interval '10 minutes'), v_now - interval '24 hours');

  SELECT count(*) INTO n FROM public.expenses WHERE created_at > v_since AND deleted_at IS NULL;
  IF n > 0 AND public.crew_event_wake('controller', n || ' new expense(s) were recorded since ' || to_char(v_since AT TIME ZONE 'Africa/Lagos', 'DD Mon HH24:MI') || ' (Lagos). Check them for duplicates, wrong amounts and missing receipts, and propose what is needed. Read them with the expenses source, newest first.') THEN woken := woken || 'controller'::text; END IF;

  SELECT count(*) INTO n FROM public.invoices WHERE created_at > v_since AND deleted_at IS NULL;
  IF n > 0 AND public.crew_event_wake('revenue', n || ' new invoice(s) were created since ' || to_char(v_since AT TIME ZONE 'Africa/Lagos', 'DD Mon HH24:MI') || ' (Lagos). Check them against the clients and against earlier invoices for duplicates and wrong amounts, and tell your manager what you find. Read them with the invoices source, newest first.') THEN woken := woken || 'revenue'::text; END IF;

  SELECT count(*) INTO n FROM public.payment_batches WHERE created_at > v_since AND deleted_at IS NULL;
  IF n > 0 AND public.crew_event_wake('treasury', n || ' new payment batch(es) were created since ' || to_char(v_since AT TIME ZONE 'Africa/Lagos', 'DD Mon HH24:MI') || ' (Lagos). Check the totals, the payees (by fingerprint, never account numbers) and duplicates against earlier batches, and report to your manager. Read them with the payment_batches source.') THEN woken := woken || 'treasury'::text; END IF;

  SELECT count(*) INTO n FROM public.agent_flags WHERE created_at > v_since AND status = 'open' AND rule_code ~ '^(FL|EX)[0-9]+$';
  IF n > 0 AND public.crew_event_wake('ops_head', n || ' new missing-receipt item(s) were flagged since ' || to_char(v_since AT TIME ZONE 'Africa/Lagos', 'DD Mon HH24:MI') || ' (Lagos) by the receipt follow-up rules. Check who has been reminded and who has not answered, and tell your manager what needs chasing.') THEN woken := woken || 'ops_head'::text; END IF;

  -- self-improvement: once a week each executive reviews its own work (two at a time, so they are spread out and the cost stays small)
  FOR r IN SELECT a.slug FROM public.crew_agents a WHERE a.active AND NOT EXISTS (
             SELECT 1 FROM public.crew_wake_queue q WHERE q.agent_id = a.id AND q.reason LIKE 'WEEKLY SELF-REVIEW%' AND q.created_at > v_now - interval '7 days')
           ORDER BY random() LIMIT 2 LOOP
    IF public.crew_event_wake(r.slug, 'WEEKLY SELF-REVIEW: read your notes, what the owner approved and rejected this week, the mistakes logged against you and what he answered. Write down what you learned (op note), name one habit you will change, file one improvement idea if the system could do something for you (op idea), and ask the owner at most 3 new questions you still need answered to work on your own. Be short.') THEN woken := woken || r.slug; END IF;
  END LOOP;

  -- the daily stand-up: the first scan of the day after the owner arrives wakes the CFO to ask each head what they are working on and keep notes
  -- (the way the villagers in the video bump into each other and ask what is going on)
  IF NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE 'DAILY STAND-UP%' AND q.created_at > v_now - interval '20 hours')
     AND public.crew_event_wake('cfo', 'DAILY STAND-UP: ask each of your direct reports, with one short message each (op message to their slug), what they are working on, what is stuck and what they need from a colleague; wake only those who are not already running. Write what you learn as notes. Then include a one-line team status in your next briefing.') THEN
    woken := woken || 'cfo'::text;
  END IF;

  UPDATE public.crew_settings SET last_event_scan_at = v_now WHERE id;
  RETURN jsonb_build_object('scanned_since', v_since, 'woken', woken);
END $$;
REVOKE ALL ON FUNCTION public.crew_event_scan() FROM PUBLIC, anon, authenticated;
