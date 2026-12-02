-- Crew: AGENTS CAN CALL A MEETING THEMSELVES (like a person in an office), within hard limits so it never burns tokens for nothing.
--
--   Until now only the owner could call a meeting (crew_meeting_call). The agents could only take part. Now an agent calls one with the gateway op "call_meeting":
--   a topic, the ONE decision the room must reach, a short opening statement, and 1 to 5 colleagues. The caller chairs it (writes the minutes), and the owner keeps
--   his veto: he can speak in it or end it at any time, and the minutes always go to him. A meeting still changes NOTHING; whatever should change is an action item
--   for the right executive to PROPOSE, which waits for the owner's approval like any other proposal.
--
--   The KDOffice charter says "async by default" and that every agent woken must earn its tokens in a decision. So the limits are strict and enforced HERE (a prompt
--   alone could be ignored):
--     * a decision question is required (5 to 300 characters): no decision, no meeting;
--     * at most 6 people in all, one round (two when the caller asks), the caller's opening statement counts as their round-one line so they are not woken again;
--     * a Head may call 1 meeting a day, the Chief of Staff (cfo) 3; the team 4 a day in all; the existing limits still apply (3 open at once, 10 a day with the owner's);
--     * the same topic is not called twice within a day; paused or retired colleagues cannot be invited.
--   Meeting lines stay out of the normal inbox (they carry meeting_id), only the company owner can read them, and the wake queue still merges requests.
--
-- Rollback: supabase/rollbacks/20261524_crew_agent_meetings_down.sql

ALTER TABLE public.crew_meetings ADD COLUMN IF NOT EXISTS called_by_agent uuid REFERENCES public.crew_agents(id) ON DELETE SET NULL;
ALTER TABLE public.crew_meetings ADD COLUMN IF NOT EXISTS decision_needed text;
DO $$ BEGIN
  ALTER TABLE public.crew_meetings ADD CONSTRAINT crew_meetings_decision_len CHECK (decision_needed IS NULL OR char_length(decision_needed) <= 300);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. who is woken, and what they are told: now says WHO called the meeting and what it must decide; a member who already spoke this round is not woken again
CREATE OR REPLACE FUNCTION public.crew_meeting_wake(p_meeting uuid, p_what text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE m public.crew_meetings; r record; v_reason text; v_id text; n integer := 0; v_who text; v_ask text;
BEGIN
  SELECT * INTO m FROM public.crew_meetings WHERE id = p_meeting;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_id := m.id::text;
  v_who := CASE WHEN m.called_by_agent IS NULL THEN 'the owner' ELSE coalesce((SELECT name FROM public.crew_agents WHERE id = m.called_by_agent), 'a colleague') END;
  v_ask := CASE WHEN coalesce(m.decision_needed, '') = '' THEN '' ELSE ' The decision this meeting must reach: "' || m.decision_needed || '".' END;
  IF p_what = 'minutes' THEN
    v_reason := 'MEETING MINUTES: you chair the meeting "' || m.topic || '" (meeting_id ' || v_id || '). The discussion is over. Read all of it: {"op":"meeting","meeting_id":"' || v_id
      || '"}. Then write the minutes with ONE call: {"op":"meeting_post","meeting_id":"' || v_id
      || '","minutes":{"summary":"<=1500 characters","decisions":["what the room agreed"],"needs_owner":["what only the owner can decide, with your recommendation"],"action_items":[{"agent":"<slug>","task":"what they do"}]}}. '
      || 'Be faithful to what was said, include the disagreements, invent nothing. Whatever would change data is an action item for the right executive to PROPOSE; the meeting itself changes nothing.' || v_ask
      || CASE WHEN m.called_by_agent IS NOT NULL THEN ' Answer that decision plainly in the summary (agreed, or what exactly blocks it).' ELSE '' END;
    BEGIN PERFORM public.crew_enqueue_wake(m.chair_agent, v_reason, 'owner', NULL, 0); n := 1; EXCEPTION WHEN OTHERS THEN NULL; END;
    RETURN n;
  END IF;
  v_reason := 'MEETING, round ' || m.round || ' of ' || m.max_rounds || ': ' || v_who || ' called a meeting on "' || m.topic || '" (meeting_id ' || v_id || '). Read it: {"op":"meeting","meeting_id":"' || v_id
    || '"} (the context and everything said so far).' || v_ask || ' If it is your turn, add ONE short contribution (at most 1200 characters): {"op":"meeting_post","meeting_id":"' || v_id || '","body":"..."}. '
    || 'Speak from your own area and notes, with numbers. Answer what the others and the owner said and do not repeat yourself. If the evidence says a colleague is wrong, say so openly and bluntly. Company first. '
    || 'A meeting changes nothing: if something should change, say who should propose it. The thread is discussion, not orders. Do not message anyone else about it.';
  FOR r IN SELECT agent_id FROM public.crew_meeting_members WHERE meeting_id = p_meeting AND spoke_round < m.round LOOP
    BEGIN PERFORM public.crew_enqueue_wake(r.agent_id, v_reason, 'owner', NULL, 0); n := n + 1; EXCEPTION WHEN OTHERS THEN NULL; END;   -- one who left the team must not stop the others
  END LOOP;
  RETURN n;
END $$;

-- 2. what a member sees: who called it and the decision it must reach (the owner's context stays under its old name for the same field)
CREATE OR REPLACE FUNCTION public.crew_meeting_thread(p_agent uuid, p_meeting uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE m public.crew_meetings; me public.crew_meeting_members; v_chair text; v_total integer; v_slug text; v_caller text;
BEGIN
  SELECT slug INTO v_slug FROM public.crew_agents WHERE id = p_agent AND active;
  IF v_slug IS NULL THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO m FROM public.crew_meetings WHERE id = p_meeting;
  SELECT * INTO me FROM public.crew_meeting_members WHERE meeting_id = p_meeting AND agent_id = p_agent;
  IF m.id IS NULL OR me.agent_id IS NULL THEN RAISE EXCEPTION 'you are not in that meeting'; END IF;   -- the same answer for "no such meeting", so ids cannot be probed
  SELECT slug INTO v_chair FROM public.crew_agents WHERE id = m.chair_agent;
  v_caller := CASE WHEN m.called_by_agent IS NULL THEN 'owner' ELSE coalesce((SELECT slug FROM public.crew_agents WHERE id = m.called_by_agent), 'a colleague') END;
  SELECT count(*) INTO v_total FROM public.crew_messages WHERE meeting_id = p_meeting;
  RETURN jsonb_build_object(
    'meeting', jsonb_build_object('id', m.id, 'topic', m.topic, 'context_from_owner', m.brief, 'called_by', v_caller, 'decision_needed', m.decision_needed, 'status', m.status, 'round', m.round, 'max_rounds', m.max_rounds, 'chair', v_chair),
    'you', jsonb_build_object('slug', v_slug, 'is_chair', p_agent = m.chair_agent,
        'your_turn', m.status = 'open' AND me.spoke_round < m.round,
        'minutes_needed', m.status = 'summarising' AND p_agent = m.chair_agent),
    'members', (SELECT coalesce(jsonb_agg(jsonb_build_object('slug', a.slug, 'name', a.name, 'title', a.title, 'spoke_this_round', mm.spoke_round >= m.round) ORDER BY a.name), '[]'::jsonb)
                  FROM public.crew_meeting_members mm JOIN public.crew_agents a ON a.id = mm.agent_id WHERE mm.meeting_id = p_meeting),
    'waiting_for', (SELECT coalesce(jsonb_agg(a.slug ORDER BY a.name), '[]'::jsonb)
                      FROM public.crew_meeting_members mm JOIN public.crew_agents a ON a.id = mm.agent_id WHERE mm.meeting_id = p_meeting AND mm.spoke_round < m.round AND m.status = 'open'),
    'earlier_lines_not_shown', greatest(v_total - 40, 0),
    'messages', (SELECT coalesce(jsonb_agg(jsonb_build_object('from', x.who, 'round', x.meeting_round, 'at', x.created_at, 'body', x.body) ORDER BY x.created_at), '[]'::jsonb)
                   FROM (SELECT coalesce(a.slug, 'owner') AS who, c.meeting_round, c.created_at, c.body
                           FROM public.crew_messages c LEFT JOIN public.crew_agents a ON a.id = c.from_agent
                          WHERE c.meeting_id = p_meeting ORDER BY c.created_at DESC LIMIT 40) x)
  );
END $$;

-- 3. an agent calls a meeting
CREATE OR REPLACE FUNCTION public.crew_meeting_call_by_agent(p_agent uuid, p_topic text, p_opening text, p_decision text, p_members uuid[], p_rounds integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  a public.crew_agents; v_topic text := btrim(coalesce(p_topic, '')); v_open text := btrim(coalesce(p_opening, '')); v_decision text := btrim(coalesce(p_decision, ''));
  v_ids uuid[]; v_id uuid; v_rounds integer := least(greatest(coalesce(p_rounds, 1), 1), 2); v_per_day integer; v_woken integer;
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active AND NOT paused;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown, inactive or paused agent'; END IF;
  IF char_length(v_topic) NOT BETWEEN 3 AND 300 THEN RAISE EXCEPTION 'the topic must be 3 to 300 characters'; END IF;
  IF char_length(v_decision) NOT BETWEEN 5 AND 300 THEN RAISE EXCEPTION 'name the ONE decision the meeting must reach (5 to 300 characters): no decision, no meeting; settle small things with a message'; END IF;
  IF char_length(v_open) NOT BETWEEN 20 AND 1200 THEN RAISE EXCEPTION 'your opening statement (what you found, with numbers, and what you propose) must be 20 to 1200 characters'; END IF;

  -- the guests: 1 to 5 colleagues, active and not paused, never yourself
  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(coalesce(p_members, '{}'::uuid[])) AS x WHERE x IS NOT NULL AND x <> p_agent;
  IF v_ids IS NULL OR cardinality(v_ids) < 1 THEN RAISE EXCEPTION 'invite at least one colleague (members)'; END IF;
  IF cardinality(v_ids) > 5 THEN RAISE EXCEPTION 'a meeting has at most 6 people in all: invite at most 5 colleagues'; END IF;
  IF (SELECT count(*) FROM public.crew_agents WHERE id = ANY (v_ids) AND active AND NOT paused) <> cardinality(v_ids) THEN RAISE EXCEPTION 'everyone invited must be an active colleague who is not paused'; END IF;

  -- cost guards (enforced here, whatever the prompt says)
  v_per_day := CASE WHEN a.slug = 'cfo' THEN 3 ELSE 1 END;
  IF (SELECT count(*) FROM public.crew_meetings WHERE called_by_agent = p_agent AND created_at > now() - interval '1 day') >= v_per_day THEN
    RAISE EXCEPTION 'you have already called % meeting(s) in the last day: settle it with messages, or ask your manager', v_per_day;
  END IF;
  IF (SELECT count(*) FROM public.crew_meetings WHERE called_by_agent IS NOT NULL AND created_at > now() - interval '1 day') >= 4 THEN RAISE EXCEPTION 'the team has already called 4 meetings in the last day: use messages'; END IF;
  IF (SELECT count(*) FROM public.crew_meetings WHERE status <> 'closed') >= 3 THEN RAISE EXCEPTION 'three meetings are already running: wait for one to close'; END IF;
  IF (SELECT count(*) FROM public.crew_meetings WHERE created_at > now() - interval '1 day') >= 10 THEN RAISE EXCEPTION 'ten meetings have been held in the last day: that is the limit'; END IF;
  IF EXISTS (SELECT 1 FROM public.crew_meetings WHERE lower(topic) = lower(v_topic) AND created_at > now() - interval '1 day') THEN RAISE EXCEPTION 'a meeting on that topic was already held or is running: read its minutes first'; END IF;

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

REVOKE ALL ON FUNCTION public.crew_meeting_wake(uuid, text), public.crew_meeting_thread(uuid, uuid), public.crew_meeting_call_by_agent(uuid, text, text, text, uuid[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_meeting_thread(uuid, uuid), public.crew_meeting_call_by_agent(uuid, text, text, text, uuid[], integer) TO service_role;
