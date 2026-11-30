-- Run after 20261506000000_kdoffice_charter.sql, inside something that rolls back (the block ends with an exception that carries the result).
-- Every "ok=" must be true. It touches only a throwaway proposal and mistake rows.
DO $t$
DECLARE
  o text := ''; cfo uuid; fh uuid; ctrl uuid; ops uuid; mk uuid; eng uuid; ppl uuid; n integer; q uuid;
  carve constant text := 'except Cliq follow-ups, which are signed as sent via KDOffice rather than tagged AI';
BEGIN
  SELECT id INTO cfo FROM public.crew_agents WHERE slug = 'cfo';
  SELECT id INTO fh FROM public.crew_agents WHERE slug = 'finance_head';
  SELECT id INTO ctrl FROM public.crew_agents WHERE slug = 'controller';
  SELECT id INTO ops FROM public.crew_agents WHERE slug = 'ops_head';
  SELECT id INTO mk FROM public.crew_agents WHERE slug = 'marketing_head';
  SELECT id INTO eng FROM public.crew_agents WHERE slug = 'engineering_head';
  SELECT id INTO ppl FROM public.crew_agents WHERE slug = 'people_head';

  -- 1. who reports to whom, title, name
  o := o || 'margaret_under_henry=' || ((SELECT reports_to FROM public.crew_agents WHERE slug = 'people_head') = ops) || '; ';
  o := o || 'edmund_under_charles=' || ((SELECT reports_to FROM public.crew_agents WHERE slug = 'controller') = fh) || '; ';
  o := o || 'five_heads_under_hale=' || ((SELECT count(*) FROM public.crew_agents WHERE slug IN ('finance_head', 'marketing_head', 'ndi_head', 'ops_head', 'engineering_head') AND active AND reports_to = cfo) = 5) || '; ';
  o := o || 'hale_title_name=' || ((SELECT title || '|' || name FROM public.crew_agents WHERE slug = 'cfo') = 'Chief of Staff|Hale Stone') || '; ';
  o := o || 'nobody_called_hale_king=' || (NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE name = 'Hale King')) || '; ';
  o := o || 'role_and_slug_kept=' || ((SELECT role FROM public.crew_agents WHERE slug = 'cfo') = 'cfo') || '; ';

  -- 2. the paragraphs
  o := o || 'shared_on_every_active_agent=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.active AND p.instructions NOT LIKE '%CHARTER (all agents%')) || '; ';
  o := o || 'shared_once_each=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p WHERE (length(p.instructions) - length(replace(p.instructions, 'CHARTER (all agents', ''))) / length('CHARTER (all agents') > 1)) || '; ';
  o := o || 'carve_out_exact_wording=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.active AND position(carve IN p.instructions) = 0)) || '; ';
  o := o || 'shared_says_cfo_is_hale_and_tech_goes_to_arthur=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.active
      AND (p.instructions NOT LIKE '%they now mean Hale Stone, now Chief of Staff%' OR p.instructions NOT LIKE '%escalate straight to Arthur (engineering_head), not through Hale%'))) || '; ';
  o := o || 'hale_paragraph_only_on_hale=' || ((SELECT count(*) FROM public.crew_agent_private WHERE instructions LIKE '%CHIEF OF STAFF (your title%') = 1 AND (SELECT instructions LIKE '%SITUATIONAL REVIEW, MANDATORY%UNBLOCKING%FINANCIAL BACKSTOP%' FROM public.crew_agent_private WHERE agent_id = cfo)) || '; ';
  o := o || 'arthur_paragraph_only_on_arthur=' || ((SELECT count(*) FROM public.crew_agent_private WHERE instructions LIKE '%ENGINEERING CHARTER.%') = 1 AND (SELECT instructions LIKE '%APPROVAL GATE, STRUCTURAL%INTERNAL TECHNICAL SUPPORT%IMPROVEMENT MANDATE%STRATEGY PARTNER TO HALE%SubSync%' FROM public.crew_agent_private WHERE agent_id = eng)) || '; ';
  o := o || 'old_low_risk_clearing_gone=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private WHERE instructions LIKE '%may be cleared by the CFO%' OR instructions LIKE '%clear low-risk engineering changes%')) || '; ';
  o := o || 'briefing_says_chief_of_staff=' || ((SELECT instructions LIKE '%Prepared by <your name>, Chief of Staff%' AND instructions NOT LIKE '%Chief Financial Officer%' FROM public.crew_agent_private WHERE agent_id = cfo)) || '; ';
  o := o || 'charter_in_knowledge=' || (SELECT count(*) = 1 FROM public.crew_knowledge WHERE topic = 'charter' AND body LIKE '%HIRING AND FIRING, MECHANICALLY%' AND body LIKE '%' || carve || '%') || '; ';

  -- 3. hiring and firing: only Hale may propose; Charles and Henry lost the right and the database refuses them anyway
  o := o || 'heads_lost_right=' || (NOT EXISTS (SELECT 1 FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.slug IN ('finance_head', 'ops_head') AND (p.allowed_actions && ARRAY['agent.retire', 'agent.hire']))) || '; ';
  o := o || 'hale_has_right=' || ((SELECT allowed_actions @> ARRAY['agent.retire', 'agent.hire'] FROM public.crew_agent_private WHERE agent_id = cfo)) || '; ';
  o := o || 'heads_text_routes_to_hale=' || ((SELECT bool_and(instructions LIKE '%you do NOT propose anything to the owner%' AND instructions NOT LIKE '%propose letting them go AND a replacement in the same run%') FROM public.crew_agent_private p JOIN public.crew_agents a ON a.id = p.agent_id WHERE a.slug IN ('finance_head', 'ops_head'))) || '; ';
  BEGIN
    INSERT INTO public.crew_proposals (agent_id, action, summary, payload, risk) VALUES (fh, 'agent.retire', 'x', '{"agent":"controller"}', 'high');
    o := o || 'FAIL_charles_proposed_retire; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'charles_refused=' || (SQLERRM LIKE '%only Hale%') || '; '; END;
  BEGIN
    INSERT INTO public.crew_proposals (agent_id, action, summary, payload, risk) VALUES (ops, 'agent.hire', 'x', '{"name":"Zed Quill","replaces":"people_head"}', 'medium');
    o := o || 'FAIL_henry_proposed_hire; ';
  EXCEPTION WHEN OTHERS THEN o := o || 'henry_refused=' || (SQLERRM LIKE '%only Hale%') || '; '; END;
  INSERT INTO public.crew_proposals (agent_id, action, summary, payload, risk) VALUES (cfo, 'agent.retire', 'x', '{"agent":"controller"}', 'high') RETURNING id INTO q;
  o := o || 'hale_can_file=' || (q IS NOT NULL) || '; ';

  -- 4. the third mistake tells Hale (once), and only when a Head logged it
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent) VALUES (ctrl, 'duplicate', 'first', fh), (ctrl, 'wrong_numbers', 'second', fh);
  SELECT count(*) INTO n FROM public.crew_messages WHERE to_agent = cfo AND body LIKE 'Automatic notice%';
  o := o || 'no_notice_at_two=' || (n = 0) || '; ';
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent) VALUES (ctrl, 'missed_deadline', 'third', fh);
  SELECT count(*) INTO n FROM public.crew_messages WHERE to_agent = cfo AND from_agent = fh AND kind = 'report' AND body LIKE 'Automatic notice%' AND body LIKE '%Edmund Whitcombe%' AND body LIKE '%third%';
  o := o || 'notice_at_three=' || (n = 1) || '; ';
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent) VALUES (ctrl, 'other', 'fourth', fh);
  SELECT count(*) INTO n FROM public.crew_messages WHERE to_agent = cfo AND body LIKE 'Automatic notice%';
  o := o || 'no_second_notice=' || (n = 1) || '; ';
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent) VALUES (ppl, 'other', 'one', ops), (ppl, 'other', 'two', ops);
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent) VALUES (ppl, 'other', 'owner logged the third', NULL);   -- the owner or the system: no message
  SELECT count(*) INTO n FROM public.crew_messages WHERE to_agent = cfo AND body LIKE 'Automatic notice%' AND body LIKE '%Margaret%';
  o := o || 'owner_logged_third_sends_nothing=' || (n = 0) || '; ';

  -- 5. Arthur's gate: an external change is the owner's alone, even if someone files it as "manager_or_owner"; a Drive action is not touched by this rule
  INSERT INTO public.crew_proposals (agent_id, action, summary, payload, risk, requires_approver) VALUES (eng, 'external.github', 'x', '{}', 'low', 'manager_or_owner') RETURNING id INTO q;
  o := o || 'external_forced_to_owner=' || ((SELECT requires_approver FROM public.crew_proposals WHERE id = q) = 'owner') || '; ';
  INSERT INTO public.crew_proposals (agent_id, action, summary, payload, risk, requires_approver) VALUES (mk, 'drive.create', 'x', '{}', 'low', 'manager_or_owner') RETURNING id INTO q;
  o := o || 'drive_rule_untouched=' || ((SELECT requires_approver FROM public.crew_proposals WHERE id = q) = 'manager_or_owner') || '; ';

  RAISE EXCEPTION 'RESULT: %', o;
END $t$;
