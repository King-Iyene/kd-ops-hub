-- Run after 20261524000000_crew_agent_meetings.sql, inside something that rolls back (the block ends with an exception that carries the result).
-- Checks: an agent can call a meeting only with a decision, a real opening statement and at least one active colleague; the caller chairs it, is a member, opens with their own line
-- and is not woken for it; the guests are woken with who called it and the decision; there is NO cap on how many meetings or how many at once, only no second meeting on a topic that is still open; a paused colleague cannot be invited; members read who called it; when everyone spoke the tick asks the chair for minutes, which carry the decision
-- question; the minutes close it and go to the owner.
DO $t$
DECLARE
  o text := ''; cfo uuid; a2 uuid; a3 uuid; a4 uuid; a5 uuid; many uuid[]; m1 uuid; m2 uuid; m3 uuid; m4 uuid; res jsonb; n integer;
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo' AND active;
  SELECT id INTO a2 FROM public.crew_agents WHERE active AND NOT paused AND id <> cfo ORDER BY slug LIMIT 1;
  SELECT id INTO a3 FROM public.crew_agents WHERE active AND NOT paused AND id NOT IN (cfo, a2) ORDER BY slug LIMIT 1;
  SELECT id INTO a4 FROM public.crew_agents WHERE active AND NOT paused AND id NOT IN (cfo, a2, a3) ORDER BY slug LIMIT 1;
  SELECT id INTO a5 FROM public.crew_agents WHERE active AND NOT paused AND id NOT IN (cfo, a2, a3, a4) ORDER BY slug LIMIT 1;
  DELETE FROM public.crew_wake_queue;
  DELETE FROM public.crew_meetings;   -- a clean slate to count the day's limits in (rolled back with everything else)

  BEGIN PERFORM public.crew_meeting_call_by_agent(gen_random_uuid(), 'Cash runway', 'We have a gap of 3m next month and I need a decision soon', 'Do we delay the vendor run', ARRAY[a3]); o := o || 'FAIL unknown agent; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok unknown agent refused; '; END;
  BEGIN PERFORM public.crew_meeting_call_by_agent(a2, 'Cash runway', 'We have a gap of 3m next month and I need a decision soon', '', ARRAY[a3]); o := o || 'FAIL no decision; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok no decision refused; '; END;
  BEGIN PERFORM public.crew_meeting_call_by_agent(a2, 'Cash runway', 'short', 'Do we delay the vendor run', ARRAY[a3]); o := o || 'FAIL short opening; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok short opening refused; '; END;
  BEGIN PERFORM public.crew_meeting_call_by_agent(a2, 'Cash runway', 'We have a gap of 3m next month and I need a decision soon', 'Do we delay the vendor run', ARRAY[]::uuid[]); o := o || 'FAIL nobody invited; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok nobody invited refused; '; END;
  BEGIN PERFORM public.crew_meeting_call_by_agent(a2, 'Cash runway', 'We have a gap of 3m next month and I need a decision soon', 'Do we delay the vendor run', ARRAY[a2]); o := o || 'FAIL only myself; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok only myself refused; '; END;
  SELECT array_agg(id) INTO many FROM (SELECT id FROM public.crew_agents WHERE active AND NOT paused AND id <> a2 LIMIT 6) s;
  IF cardinality(many) = 6 THEN
    -- six guests is fine now (no cap on the size of a meeting)
    PERFORM public.crew_meeting_call_by_agent(a2, 'Cash runway', 'We have a gap of 3m next month and I need a decision soon', 'Do we delay the vendor run', many); o := o || 'six_guests=ok; ';
    DELETE FROM public.crew_meetings;
    DELETE FROM public.crew_wake_queue;
  END IF;

  -- a Head calls one
  res := public.crew_meeting_call_by_agent(a2, '  Cash runway  ', 'We have a gap of 3m next month and I need a decision soon', 'Do we delay the vendor run?', ARRAY[a3, a4]);
  m1 := (res ->> 'meeting_id')::uuid;
  o := o || 'people=' || (res ->> 'people') || ' rounds=' || (res ->> 'rounds') || ' woken=' || (res ->> 'woken') || '; ';
  o := o || 'caller_chairs=' || (SELECT chair_agent = a2 AND called_by_agent = a2 AND called_by IS NULL FROM public.crew_meetings WHERE id = m1) || ' topic=' || (SELECT topic FROM public.crew_meetings WHERE id = m1) || '; ';
  o := o || 'caller_spoke=' || (SELECT spoke_round FROM public.crew_meeting_members WHERE meeting_id = m1 AND agent_id = a2) || ' opening_line=' || (SELECT count(*) FROM public.crew_messages WHERE meeting_id = m1 AND from_agent = a2) || '; ';
  o := o || 'guests_woken=' || (SELECT count(*) FROM public.crew_wake_queue WHERE status = 'pending' AND reason LIKE 'MEETING, round 1 of 1: %called a meeting on "Cash runway"%decision this meeting must reach: "Do we delay the vendor run?"%') || ' caller_woken=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a2) || '; ';
  res := public.crew_meeting_thread(a3, m1);
  o := o || 'thread_called_by=' || (res -> 'meeting' ->> 'called_by') || ' decision=' || (res -> 'meeting' ->> 'decision_needed') || ' your_turn=' || (res -> 'you' ->> 'your_turn') || '; ';

  -- NO caps: the same Head can call a second meeting the same day
  m4 := (public.crew_meeting_call_by_agent(a2, 'Another one', 'We have a second thing and it also needs the team today', 'Do we hire for it', ARRAY[a3]) ->> 'meeting_id')::uuid; o := o || 'second_same_day=ok; ';
  BEGIN PERFORM public.crew_meeting_call_by_agent(cfo, 'CASH RUNWAY', 'Same topic again with different words but the same subject matter', 'Do we delay the vendor run', ARRAY[a3]); o := o || 'FAIL same topic; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok same open topic refused; '; END;
  m2 := (public.crew_meeting_call_by_agent(cfo, 'Hiring plan', 'We need to decide whether the team grows before the new quarter starts', 'Do we open one role', ARRAY[a3]) ->> 'meeting_id')::uuid;
  m3 := (public.crew_meeting_call_by_agent(cfo, 'Pricing review', 'Prices have not moved in a year and costs have, so we decide now', 'Do we raise prices 5 percent', ARRAY[a4]) ->> 'meeting_id')::uuid;
  -- a fourth and fifth open meeting, and a meeting with all the others, are fine too
  PERFORM public.crew_meeting_call_by_agent(cfo, 'Tax calendar', 'Three filings fall due in the same fortnight and we should plan them', 'Who prepares which filing', ARRAY[a3]);
  PERFORM public.crew_meeting_call_by_agent(cfo, 'Whole team', 'Everyone should hear this change to the month-end close before it starts', 'Do we move the close to the 3rd', ARRAY[a3, a4, a5]);
  o := o || 'open_meetings=' || (SELECT count(*) FROM public.crew_meetings WHERE status <> 'closed') || '; ';

  -- run the first meeting to the end: the guests speak, the tick asks the chair for the minutes (with the decision), the minutes close it and go to the owner
  DELETE FROM public.crew_wake_queue;
  PERFORM public.crew_meeting_post(a3, m1, 'Delay the vendor run by a week: cash lands on the 12th.');
  PERFORM public.crew_meeting_post(a4, m1, 'Agree, but pay the two small vendors now.');
  PERFORM public.crew_meeting_tick();
  o := o || 'status_after_round=' || (SELECT status FROM public.crew_meetings WHERE id = m1) || ' chair_asked=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a2 AND reason LIKE 'MEETING MINUTES:%decision this meeting must reach: "Do we delay the vendor run?"%Answer that decision plainly%') || '; ';
  res := public.crew_meeting_post(a2, m1, '', jsonb_build_object('summary', 'Agreed: delay the big run a week, pay the two small vendors now.', 'decisions', jsonb_build_array('Delay the vendor run'), 'needs_owner', '[]'::jsonb, 'action_items', jsonb_build_array(jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a3), 'task', 'Propose the delayed schedule'))));
  o := o || 'closed=' || (res ->> 'closed') || ' status=' || (SELECT status FROM public.crew_meetings WHERE id = m1) || ' owner_report=' || (SELECT count(*) FROM public.crew_messages WHERE thread_id = m1 AND to_owner AND kind = 'report') || '; ';

  -- the meeting never shows in the normal inbox, and a paused colleague cannot be invited
  o := o || 'inbox_leak=' || (SELECT count(*) FROM public.crew_messages WHERE meeting_id = m1 AND to_agent IS NOT NULL) || '; ';
  UPDATE public.crew_agents SET paused = true WHERE id = a5;
  DELETE FROM public.crew_meetings WHERE id IN (m2, m3, m4);
  BEGIN PERFORM public.crew_meeting_call_by_agent(cfo, 'Paused guest', 'We should hear from the paused colleague but cannot, so this must fail', 'Does the paused guest matter', ARRAY[a5]); o := o || 'FAIL paused guest; '; EXCEPTION WHEN OTHERS THEN o := o || 'ok paused guest refused; '; END;
  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
