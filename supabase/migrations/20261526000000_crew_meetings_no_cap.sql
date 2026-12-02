-- Crew: NO CAP ON MEETINGS. The owner asked for the agents to be free to meet whenever a decision needs it.
-- Removes the daily limits (per agent, per team, per day), the "three open at once" limit, and the 5-guest limit on agent-called meetings,
-- and the same count limits (3 open, 10 a day, 8 people) on meetings the owner calls. Kept: valid topic/decision/opening text, active unpaused guests, and no second
-- meeting on a topic that is still open. The agents still say nothing when they have nothing useful to say (the prompt), so tokens are spent on decisions.

CREATE OR REPLACE FUNCTION public.crew_meeting_call_by_agent(p_agent uuid, p_topic text, p_opening text, p_decision text, p_members uuid[], p_rounds integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public.crew_agents; v_topic text := btrim(coalesce(p_topic, '')); v_open text := btrim(coalesce(p_opening, '')); v_decision text := btrim(coalesce(p_decision, ''));
  v_ids uuid[]; v_id uuid; v_rounds integer := least(greatest(coalesce(p_rounds, 1), 1), 2); v_woken integer;
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active AND NOT paused;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown, inactive or paused agent'; END IF;
  IF char_length(v_topic) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'the topic must be 3 to 300 characters'; END IF;
  IF char_length(v_decision) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'name the ONE decision the meeting must reach (5 to 300 characters): no decision, no meeting; settle small things with a message'; END IF;
  IF char_length(v_open) NOT BETWEEN 20 AND 1200 THEN RAISE EXCEPTION 'your opening statement (what you found, with numbers, and what you propose) must be 20 to 1200 characters'; END IF;

  -- the guests: any number of colleagues, active and not paused, never yourself
  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(coalesce(p_members, '{}'::uuid[])) AS x WHERE x IS NOT NULL AND x <> p_agent;
  IF v_ids IS NULL OR cardinality(v_ids) < 1 THEN RAISE EXCEPTION 'invite at least one colleague (members)'; END IF;
  IF (SELECT count(*) FROM public.crew_agents WHERE id = ANY (v_ids) AND active AND NOT paused) <> cardinality(v_ids) THEN RAISE EXCEPTION 'everyone invited must be an active colleague who is not paused'; END IF;

  -- no limit on how many meetings, how many at once, or how big: the owner wants the team free to meet whenever a decision needs it.
  -- The only guard left is against a double-call by mistake: the same topic while that meeting is still open.
  IF EXISTS (SELECT 1 FROM public.crew_meetings WHERE lower(topic) = lower(v_topic) AND status <> 'closed') THEN RAISE EXCEPTION 'a meeting on that topic is already running: join it instead'; END IF;

  INSERT INTO public.crew_meetings (topic, brief, chair_agent, called_by, called_by_agent, decision_needed, max_rounds)
  VALUES (v_topic, '', p_agent, NULL, p_agent, v_decision, v_rounds) RETURNING id INTO v_id;
  -- the caller opens the room with their statement, which is their round-one line (so they are not woken for it again)
  INSERT INTO public.crew_meeting_members (meeting_id, agent_id, spoke_round) VALUES (v_id, p_agent, 1);
  INSERT INTO public.crew_meeting_members (meeting_id, agent_id) SELECT v_id, x FROM unnest(v_ids) AS x;
  INSERT INTO public.crew_messages (thread_id, from_agent, to_agent, to_owner, kind, body, meeting_id, meeting_round)
  VALUES (v_id, p_agent, NULL, false, 'message', v_open, v_id, 1);
  v_woken := public.crew_meeting_wake(v_id, 'round');
  RETURN jsonb_build_object('meeting_id', v_id, 'people', cardinality(v_ids) + 1, 'rounds', v_rounds, 'woken', v_woken, 'you_chair', true,
    'next', 'The others answer in the next few minutes. You are woken to write the minutes when the discussion is over; the owner can join or end it at any time.');
END $$;

CREATE OR REPLACE FUNCTION public.crew_meeting_call(p_topic text, p_brief text, p_agents uuid[], p_chair uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_topic text := btrim(coalesce(p_topic, '')); v_brief text := btrim(coalesce(p_brief, '')); v_chair uuid; v_ids uuid[]; v_id uuid;
BEGIN
  IF NOT public.crew_is_company_owner() THEN RAISE EXCEPTION 'only the owner can call a meeting'; END IF;
  IF char_length(v_topic) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'the topic must be 3 to 300 characters'; END IF;
  IF char_length(v_brief) > 3000 THEN RAISE EXCEPTION 'the context may be at most 3000 characters'; END IF;
  v_chair := coalesce(p_chair, (SELECT id FROM public.crew_agents WHERE slug = 'cfo' AND active));
  IF v_chair IS NULL THEN RAISE EXCEPTION 'choose a chair'; END IF;
  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(coalesce(p_agents, '{}'::uuid[]) || v_chair) AS x WHERE x IS NOT NULL;
  IF cardinality(v_ids) < 2 THEN RAISE EXCEPTION 'a meeting needs at least 2 people'; END IF;
  IF (SELECT count(*) FROM public.crew_agents WHERE id = ANY (v_ids) AND active) <> cardinality(v_ids) THEN RAISE EXCEPTION 'everyone in a meeting must be an active member of the team'; END IF;
  -- no cap on how many meetings or how many at once

  INSERT INTO public.crew_meetings (topic, brief, chair_agent, called_by) VALUES (v_topic, v_brief, v_chair, auth.uid()) RETURNING id INTO v_id;
  INSERT INTO public.crew_meeting_members (meeting_id, agent_id) SELECT v_id, x FROM unnest(v_ids) AS x;
  PERFORM public.crew_meeting_wake(v_id, 'round');
  RETURN v_id;
END $function$;

REVOKE ALL ON FUNCTION public.crew_meeting_call_by_agent(uuid, text, text, text, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_meeting_call_by_agent(uuid, text, text, text, uuid[], integer) TO service_role;
