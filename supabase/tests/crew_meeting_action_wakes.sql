-- Run after 20261495000000_crew_meeting_action_wakes.sql, inside something that rolls back (the block ends with an exception that carries the result).
-- Checks: right after the minutes, each named agent has exactly one waiting wake even if they were woken 5 minutes earlier; a paused agent is not woken;
-- a second request is merged (no duplicates); the chair is not woken for their own item; the tick reminds once, only someone with no wake since the minutes.
DO $t$
DECLARE
  o text := ''; ow uuid; cfo uuid; a2 uuid; a3 uuid; a4 uuid; m1 uuid; m2 uuid; n integer; r jsonb;
BEGIN
  SELECT owner_profile_id INTO ow FROM public.crew_settings WHERE id;
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo' AND active;
  SELECT id INTO a2 FROM public.crew_agents WHERE active AND NOT paused AND id <> cfo ORDER BY slug LIMIT 1;
  SELECT id INTO a3 FROM public.crew_agents WHERE active AND NOT paused AND id NOT IN (cfo, a2) ORDER BY slug LIMIT 1;
  SELECT id INTO a4 FROM public.crew_agents WHERE active AND NOT paused AND id NOT IN (cfo, a2, a3) ORDER BY slug LIMIT 1;
  DELETE FROM public.crew_wake_queue;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ow, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', ow::text, true);

  m1 := public.crew_meeting_call('Action wakes', '', ARRAY[a2, a3, a4]);
  UPDATE public.crew_wake_queue SET status = 'fired', created_at = now() - interval '5 minutes';   -- everyone was woken 5 minutes ago (the cooldown case)
  UPDATE public.crew_agents SET paused = true WHERE id = a4;
  UPDATE public.crew_meetings SET status = 'summarising', summarising_at = now() WHERE id = m1;
  r := public.crew_meeting_post(cfo, m1, '', jsonb_build_object('summary', 'Done.', 'action_items', jsonb_build_array(
    jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a2), 'task', 'Chase the receivables'),
    jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a2), 'task', 'And report the total'),
    jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a4), 'task', 'Paused one'),
    jsonb_build_object('agent', 'cfo', 'task', 'Own item'))));
  o := o || 'closed=' || (r ->> 'closed')
        || ' a2_pending_wakes=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a2 AND status = 'pending')
        || ' a2_reason_has_item=' || (SELECT reason LIKE '%MEETING ACTION ITEM from "Action wakes": Chase the receivables%' AND reason LIKE '%And report the total%' FROM public.crew_wake_queue WHERE agent_id = a2 AND status = 'pending' LIMIT 1)
        || ' paused_wakes=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a4 AND status = 'pending')
        || ' chair_item_wakes=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = cfo AND status = 'pending' AND reason LIKE '%Own item%')
        || ' a2_messages=' || (SELECT count(*) FROM public.crew_messages WHERE to_agent = a2 AND body LIKE 'ACTION ITEM%') || '; ';

  -- the safety net: a meeting closed 20 minutes ago; a4's wake got lost, a3 still has the one made with the minutes (so only a4 is reminded)
  UPDATE public.crew_agents SET paused = false WHERE id = a4;
  m2 := public.crew_meeting_call('Safety net', '', ARRAY[a3, a4]);
  UPDATE public.crew_meetings SET status = 'summarising', summarising_at = now() WHERE id = m2;
  PERFORM public.crew_meeting_post(cfo, m2, '', jsonb_build_object('summary', 'Done.', 'action_items', jsonb_build_array(
    jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a3), 'task', 'Item for a3'),
    jsonb_build_object('agent', (SELECT slug FROM public.crew_agents WHERE id = a4), 'task', 'Item for a4'))));
  UPDATE public.crew_meetings SET closed_at = now() - interval '20 minutes' WHERE id = m2;
  DELETE FROM public.crew_wake_queue WHERE agent_id = a4;                                               -- a4's wake got lost
  r := public.crew_meeting_tick();
  o := o || 'reminders=' || (r ->> 'action_reminders') || ' a4_wakes=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a4 AND status = 'pending')
        || ' checked=' || (SELECT action_wakes_checked FROM public.crew_meetings WHERE id = m2);
  r := public.crew_meeting_tick();
  o := o || ' second_tick_reminders=' || (r ->> 'action_reminders') || ' a4_wakes_after=' || (SELECT count(*) FROM public.crew_wake_queue WHERE agent_id = a4) || '; ';
  RAISE EXCEPTION 'TESTRESULT: %', o;
END $t$;
