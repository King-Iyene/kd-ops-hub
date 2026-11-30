-- Run after 20261507000000_kdoffice_charter_enforce.sql, inside something that rolls back (the block ends with an exception that carries the result).
DO $t$
DECLARE
  o text := ''; cfo uuid; fh uuid; ops uuid; mk uuid; ndi uuid; eng uuid; n integer; r jsonb; r2 jsonb;
  full_body constant text := E'DAILY BRIEFING | Mon 30 Nov\n5. TEAM REPORT: Charles: done. Charlotte: found. Amelia: no report, status unknown. Henry: blocked. Arthur: done.';
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo';
  SELECT id INTO fh FROM public.crew_agents WHERE slug = 'finance_head';
  SELECT id INTO ops FROM public.crew_agents WHERE slug = 'ops_head';
  SELECT id INTO mk FROM public.crew_agents WHERE slug = 'marketing_head';
  SELECT id INTO ndi FROM public.crew_agents WHERE slug = 'ndi_head';
  SELECT id INTO eng FROM public.crew_agents WHERE slug = 'engineering_head';

  -- 1. the briefing must cover the whole team
  BEGIN
    INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (cfo, true, 'brief', E'DAILY BRIEFING | Mon 30 Nov\n5. TEAM REPORT: Charles: done. Henry: blocked.');
    o := o || 'FAIL_partial_brief_accepted; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'partial_brief_refused=' || (SQLERRM LIKE 'Situational Review first%' AND SQLERRM LIKE '%Amelia%' AND SQLERRM LIKE '%Arthur%' AND SQLERRM LIKE '%Charlotte%' AND SQLERRM NOT LIKE '%Charles%') || '; '; END;
  BEGIN
    INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (cfo, true, 'brief', replace(full_body, 'DAILY BRIEFING', 'WEEKLY REPORT'));
    INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (cfo, true, 'brief', full_body);
    o := o || 'full_brief_and_weekly_accepted=true; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'FAIL_full_brief_refused(' || SQLERRM || '); '; END;
  INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (cfo, true, 'brief', 'Mail sweep: nothing urgent.');
  INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (fh, true, 'brief', 'DAILY BRIEFING from someone else');
  INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (cfo, true, 'alert', 'DAILY BRIEFING style but an alert');
  o := o || 'sweep_other_sender_and_alert_unaffected=true; ';

  -- 2. at most three at once
  PERFORM public.crew_wake(cfo, fh, 'a', 0); PERFORM public.crew_wake(cfo, ops, 'b', 0); PERFORM public.crew_wake(cfo, eng, 'c', 0);
  BEGIN PERFORM public.crew_wake(cfo, mk, 'd', 0); o := o || 'FAIL_fourth_wake_allowed; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'fourth_wake_refused=' || (SQLERRM LIKE 'three colleagues%') || '; '; END;
  PERFORM public.crew_wake(cfo, fh, 'again the same person', 0);   -- the same person again does not count as a fourth
  o := o || 'same_person_again_ok=true; ';
  BEGIN PERFORM public.crew_wake(fh, ops, 'x', 0); EXCEPTION WHEN OTHERS THEN o := o || 'heads_cap_not_applied_here=' || (SQLERRM NOT LIKE 'three colleagues%') || '; '; END;

  -- 3. the cadence: a clean queue, then the scan wakes Arthur and Hale (one each per scan), and does not repeat itself
  DELETE FROM public.crew_wake_queue;
  r := public.crew_charter_scan();
  o := o || 'scan1_woke_arthur=' || ((r -> 'woken') ? 'engineering_head') || '; ';
  o := o || 'scan1_woke_hale=' || ((r -> 'woken') ? 'cfo') || '; ';
  SELECT count(*) INTO n FROM public.crew_wake_queue; o := o || 'one_wake_per_agent_per_scan=' || (n = 2) || '; ';
  UPDATE public.crew_wake_queue SET status = 'fired', created_at = now() - interval '11 minutes';
  r2 := public.crew_charter_scan();
  o := o || 'scan2_woke_the_other_item=' || (jsonb_array_length(r2 -> 'woken') >= 1) || '; ';
  UPDATE public.crew_wake_queue SET status = 'fired', created_at = now() - interval '11 minutes';
  PERFORM public.crew_charter_scan();
  UPDATE public.crew_wake_queue SET status = 'fired', created_at = now() - interval '11 minutes';
  r2 := public.crew_charter_scan();
  o := o || 'subsync_once_each=' || ((SELECT count(*) FROM public.crew_wake_queue WHERE reason LIKE '%SUBSYNC AUDIT (%') = 1 AND (SELECT count(*) FROM public.crew_wake_queue WHERE reason LIKE '%SUBSYNC DISTRIBUTION (%') = 1) || '; ';
  o := o || 'improvement_review_once=' || ((SELECT count(*) FROM public.crew_wake_queue WHERE reason LIKE '%IMPROVEMENT REVIEW:%') = 1) || '; ';
  -- switched off or owner offline: nothing wakes
  DELETE FROM public.crew_wake_queue; UPDATE public.crew_settings SET watch_events = false;
  o := o || 'off_means_off=' || ((public.crew_charter_scan() ->> 'skipped') = 'event watching is off') || '; ';

  -- 4. "the CFO" in live text
  o := o || 'no_unquoted_the_CFO_left=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private WHERE instructions ~ '(?<!")\m[Tt]he CFO\M' OR persona ~ '(?<!")\m[Tt]he CFO\M')) || '; ';
  o := o || 'rename_explanation_kept=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.active AND p.instructions NOT LIKE '%say "the CFO" they now mean Hale Stone%')) || '; ';
  o := o || 'charter_topics_untouched=' || ((SELECT body FROM public.crew_knowledge WHERE topic = 'charter') LIKE '%KDOFFICE OPERATING CHARTER%') || '; ';
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
