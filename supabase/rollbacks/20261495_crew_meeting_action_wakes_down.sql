-- Rolls back 20261495000000_crew_meeting_action_wakes.sql: the 20261469 versions of crew_meeting_post and crew_meeting_tick come back.

CREATE OR REPLACE FUNCTION public.crew_meeting_post(p_agent uuid, p_meeting uuid, p_body text, p_minutes jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  m public.crew_meetings; me public.crew_meeting_members; a public.crew_agents; v_body text := btrim(coalesce(p_body, ''));
  v_summary text; v_decisions jsonb; v_needs jsonb; v_items jsonb := '[]'::jsonb; v_minutes jsonb; it jsonb; v_slug text; v_task text; t public.crew_agents; v_text text; x text;
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO m FROM public.crew_meetings WHERE id = p_meeting FOR UPDATE;
  SELECT * INTO me FROM public.crew_meeting_members WHERE meeting_id = p_meeting AND agent_id = p_agent;
  IF m.id IS NULL OR me.agent_id IS NULL THEN RAISE EXCEPTION 'you are not in that meeting'; END IF;
  IF m.status = 'closed' THEN RAISE EXCEPTION 'this meeting is closed'; END IF;
  IF char_length(v_body) > 1200 THEN RAISE EXCEPTION 'keep it to 1200 characters'; END IF;

  IF p_minutes IS NULL OR jsonb_typeof(p_minutes) = 'null' THEN
    -- an ordinary contribution
    IF v_body = '' THEN RAISE EXCEPTION 'say something (body is empty)'; END IF;
    IF m.status = 'summarising' THEN
      RAISE EXCEPTION '%', CASE WHEN p_agent = m.chair_agent THEN 'the discussion is over: send the minutes (op meeting_post with minutes)' ELSE 'the discussion is over: the chair is writing the minutes' END;
    END IF;
    IF me.spoke_round >= m.round THEN RAISE EXCEPTION 'you have already spoken in round %: wait for the next round', m.round; END IF;
    INSERT INTO public.crew_messages (thread_id, from_agent, to_agent, to_owner, kind, body, meeting_id, meeting_round)
    VALUES (m.id, p_agent, NULL, false, 'message', v_body, m.id, m.round);
    UPDATE public.crew_meeting_members SET spoke_round = m.round WHERE meeting_id = p_meeting AND agent_id = p_agent;
    RETURN jsonb_build_object('posted', true, 'round', m.round, 'waiting_for', (SELECT coalesce(jsonb_agg(ag.slug ORDER BY ag.name), '[]'::jsonb)
      FROM public.crew_meeting_members mm JOIN public.crew_agents ag ON ag.id = mm.agent_id WHERE mm.meeting_id = p_meeting AND mm.spoke_round < m.round));
  END IF;

  -- the minutes: the chair only, and only after the discussion
  IF p_agent <> m.chair_agent THEN RAISE EXCEPTION 'only the chair writes the minutes'; END IF;
  IF m.status <> 'summarising' THEN RAISE EXCEPTION 'the minutes come after the discussion: this meeting is still open'; END IF;
  IF jsonb_typeof(p_minutes) <> 'object' THEN RAISE EXCEPTION 'minutes must be an object'; END IF;
  IF jsonb_typeof(p_minutes -> 'summary') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'minutes need a summary (text)'; END IF;
  v_summary := btrim(p_minutes ->> 'summary');
  IF v_summary = '' OR char_length(v_summary) > 1500 THEN RAISE EXCEPTION 'the summary must be 1 to 1500 characters'; END IF;
  v_decisions := public.crew_meeting_clean_list(p_minutes -> 'decisions', 'decisions');
  v_needs := public.crew_meeting_clean_list(p_minutes -> 'needs_owner', 'needs_owner');
  IF p_minutes -> 'action_items' IS NOT NULL AND jsonb_typeof(p_minutes -> 'action_items') NOT IN ('array', 'null') THEN RAISE EXCEPTION 'action_items must be a list of {agent, task}'; END IF;
  IF jsonb_typeof(p_minutes -> 'action_items') = 'array' THEN
    IF jsonb_array_length(p_minutes -> 'action_items') > 10 THEN RAISE EXCEPTION 'at most 10 action items'; END IF;
    FOR it IN SELECT value FROM jsonb_array_elements(p_minutes -> 'action_items') LOOP
      IF jsonb_typeof(it) <> 'object' OR jsonb_typeof(it -> 'agent') IS DISTINCT FROM 'string' OR jsonb_typeof(it -> 'task') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'each action item needs agent (a slug) and task (text)'; END IF;
      v_slug := lower(btrim(it ->> 'agent')); v_task := btrim(it ->> 'task');
      IF v_task = '' OR char_length(v_task) > 300 THEN RAISE EXCEPTION 'each action item task must be 1 to 300 characters'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE slug = v_slug AND active) THEN RAISE EXCEPTION 'action item: nobody called "%" is on the team (use the slug)', left(v_slug, 40); END IF;
      v_items := v_items || jsonb_build_array(jsonb_build_object('agent', v_slug, 'task', v_task));
    END LOOP;
  END IF;
  v_minutes := jsonb_build_object('summary', v_summary, 'decisions', v_decisions, 'needs_owner', v_needs, 'action_items', v_items);

  UPDATE public.crew_meetings SET status = 'closed', closed_at = now(), minutes = v_minutes WHERE id = p_meeting;
  IF v_body <> '' THEN
    INSERT INTO public.crew_messages (thread_id, from_agent, to_agent, to_owner, kind, body, meeting_id, meeting_round)
    VALUES (m.id, p_agent, NULL, false, 'message', v_body, m.id, m.round);
  END IF;

  -- the report to the owner (an ordinary report: it shows in his inbox and, if he turned Cliq on, there too)
  v_text := 'MINUTES of the meeting "' || m.topic || E'"\n\n' || v_summary;
  IF jsonb_array_length(v_decisions) > 0 THEN v_text := v_text || E'\n\nDecisions:'; FOR x IN SELECT value #>> '{}' FROM jsonb_array_elements(v_decisions) LOOP v_text := v_text || E'\n- ' || x; END LOOP; END IF;
  IF jsonb_array_length(v_needs) > 0 THEN v_text := v_text || E'\n\nNeeds your decision:'; FOR x IN SELECT value #>> '{}' FROM jsonb_array_elements(v_needs) LOOP v_text := v_text || E'\n- ' || x; END LOOP; END IF;
  IF jsonb_array_length(v_items) > 0 THEN
    v_text := v_text || E'\n\nAction items:';
    FOR it IN SELECT value FROM jsonb_array_elements(v_items) LOOP
      SELECT * INTO t FROM public.crew_agents WHERE slug = it ->> 'agent';
      v_text := v_text || E'\n- ' || coalesce(t.name, it ->> 'agent') || ': ' || (it ->> 'task');
    END LOOP;
  END IF;
  INSERT INTO public.crew_messages (thread_id, from_agent, to_owner, kind, body) VALUES (m.id, p_agent, true, 'report', left(v_text, 7900));

  -- each action item goes to the executive it names (an ordinary message: they wake, within the queue's usual limits, and answer or propose what is needed)
  FOR it IN SELECT value FROM jsonb_array_elements(v_items) LOOP
    SELECT * INTO t FROM public.crew_agents WHERE slug = it ->> 'agent' AND active;
    IF FOUND AND t.id <> p_agent THEN
      INSERT INTO public.crew_messages (thread_id, from_agent, to_agent, to_owner, kind, body)
      VALUES (m.id, p_agent, t.id, false, 'message', 'ACTION ITEM from the meeting "' || m.topic || '" (minuted by ' || a.name || '): ' || (it ->> 'task')
        || ' If it needs a change of data, make a proposal for the owner to approve; do not change anything yourself.');
    END IF;
  END LOOP;
  RETURN jsonb_build_object('closed', true, 'action_items_sent', jsonb_array_length(v_items));
END $$;

CREATE OR REPLACE FUNCTION public.crew_meeting_tick() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE m record; v_next integer := 0; v_minutes integer := 0; v_closed integer := 0;
BEGIN
  FOR m IN SELECT * FROM public.crew_meetings WHERE status <> 'closed' ORDER BY created_at FOR UPDATE SKIP LOCKED LOOP
    IF m.status = 'open' THEN
      -- the round is done when every member still on the team has spoken, or after 10 minutes (a member who never answers must not hold the room)
      IF m.round_started_at < now() - interval '10 minutes'
         OR NOT EXISTS (SELECT 1 FROM public.crew_meeting_members x JOIN public.crew_agents a ON a.id = x.agent_id AND a.active WHERE x.meeting_id = m.id AND x.spoke_round < m.round) THEN
        IF m.round < m.max_rounds THEN
          UPDATE public.crew_meetings SET round = round + 1, round_started_at = now() WHERE id = m.id;
          PERFORM public.crew_meeting_wake(m.id, 'round');
          v_next := v_next + 1;
        ELSE
          UPDATE public.crew_meetings SET status = 'summarising', summarising_at = now() WHERE id = m.id;
          PERFORM public.crew_meeting_wake(m.id, 'minutes');
          v_minutes := v_minutes + 1;
        END IF;
      END IF;
    ELSIF m.status = 'summarising' AND coalesce(m.summarising_at, m.created_at) < now() - interval '15 minutes' THEN
      -- the chair never wrote the minutes: close it and tell the owner, so it does not sit open for ever
      UPDATE public.crew_meetings SET status = 'closed', closed_at = now(),
        minutes = jsonb_build_object('summary', 'The meeting was closed without minutes: the chair did not write them within 15 minutes. Read the transcript.', 'decisions', '[]'::jsonb, 'needs_owner', '[]'::jsonb, 'action_items', '[]'::jsonb)
       WHERE id = m.id;
      INSERT INTO public.crew_messages (thread_id, from_agent, to_owner, kind, body)
      VALUES (m.id, m.chair_agent, true, 'alert', 'The meeting "' || m.topic || '" was closed without minutes: I did not write them in time. The transcript is in the Meetings tab.');
      v_closed := v_closed + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('next_round', v_next, 'minutes_asked', v_minutes, 'closed_without_minutes', v_closed);
END $$;

ALTER TABLE public.crew_meetings DROP COLUMN IF EXISTS action_wakes_checked;
