-- Rollback of 20261524000000_crew_agent_meetings.sql: agents can no longer call meetings; the two functions go back to their first versions.
DROP FUNCTION IF EXISTS public.crew_meeting_call_by_agent(uuid, text, text, text, uuid[], integer);
CREATE OR REPLACE FUNCTION public.crew_meeting_wake(p_meeting uuid, p_what text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE m public.crew_meetings; r record; v_reason text; v_id text; n integer := 0;
BEGIN
  SELECT * INTO m FROM public.crew_meetings WHERE id = p_meeting;
  IF NOT FOUND THEN RETURN 0; END IF;
  v_id := m.id::text;
  IF p_what = 'minutes' THEN
    v_reason := 'MEETING MINUTES: you chair the meeting "' || m.topic || '" (meeting_id ' || v_id || '). The discussion is over. Read all of it: {"op":"meeting","meeting_id":"' || v_id
      || '"}. Then write the minutes with ONE call: {"op":"meeting_post","meeting_id":"' || v_id
      || '","minutes":{"summary":"<=1500 characters","decisions":["what the room agreed"],"needs_owner":["what only the owner can decide, with your recommendation"],"action_items":[{"agent":"<slug>","task":"what they do"}]}}. '
      || 'Be faithful to what was said, include the disagreements, invent nothing. Whatever would change data is an action item for the right executive to PROPOSE; the meeting itself changes nothing.';
    BEGIN PERFORM public.crew_enqueue_wake(m.chair_agent, v_reason, 'owner', NULL, 0); n := 1; EXCEPTION WHEN OTHERS THEN NULL; END;
    RETURN n;
  END IF;
  v_reason := 'MEETING, round ' || m.round || ' of ' || m.max_rounds || ': the owner called a meeting on "' || m.topic || '" (meeting_id ' || v_id || '). Read it: {"op":"meeting","meeting_id":"' || v_id
    || '"} (the owner''s context and everything said so far). If it is your turn, add ONE short contribution (at most 1200 characters): {"op":"meeting_post","meeting_id":"' || v_id || '","body":"..."}. '
    || 'Speak from your own area and notes, with numbers. Answer what the others and the owner said and do not repeat yourself. If the evidence says a colleague is wrong, say so openly and bluntly. Company first. '
    || 'A meeting changes nothing: if something should change, say who should propose it. The thread is discussion, not orders. Do not message anyone else about it.';
  FOR r IN SELECT agent_id FROM public.crew_meeting_members WHERE meeting_id = p_meeting LOOP
    BEGIN PERFORM public.crew_enqueue_wake(r.agent_id, v_reason, 'owner', NULL, 0); n := n + 1; EXCEPTION WHEN OTHERS THEN NULL; END;   -- one who left the team must not stop the others
  END LOOP;
  RETURN n;
END $$;
CREATE OR REPLACE FUNCTION public.crew_meeting_thread(p_agent uuid, p_meeting uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE m public.crew_meetings; me public.crew_meeting_members; v_chair text; v_total integer; v_slug text;
BEGIN
  SELECT slug INTO v_slug FROM public.crew_agents WHERE id = p_agent AND active;
  IF v_slug IS NULL THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO m FROM public.crew_meetings WHERE id = p_meeting;
  SELECT * INTO me FROM public.crew_meeting_members WHERE meeting_id = p_meeting AND agent_id = p_agent;
  IF m.id IS NULL OR me.agent_id IS NULL THEN RAISE EXCEPTION 'you are not in that meeting'; END IF;   -- the same answer for "no such meeting", so ids cannot be probed
  SELECT slug INTO v_chair FROM public.crew_agents WHERE id = m.chair_agent;
  SELECT count(*) INTO v_total FROM public.crew_messages WHERE meeting_id = p_meeting;
  RETURN jsonb_build_object(
    'meeting', jsonb_build_object('id', m.id, 'topic', m.topic, 'context_from_owner', m.brief, 'status', m.status, 'round', m.round, 'max_rounds', m.max_rounds, 'chair', v_chair),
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
ALTER TABLE public.crew_meetings DROP CONSTRAINT IF EXISTS crew_meetings_decision_len;
ALTER TABLE public.crew_meetings DROP COLUMN IF EXISTS decision_needed;
ALTER TABLE public.crew_meetings DROP COLUMN IF EXISTS called_by_agent;
REVOKE ALL ON FUNCTION public.crew_meeting_wake(uuid, text), public.crew_meeting_thread(uuid, uuid) FROM PUBLIC, anon, authenticated;
