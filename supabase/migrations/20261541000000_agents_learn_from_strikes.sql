-- Owner request 2026-12-03: when an agent gets a strike it must know, find every means not to repeat it, and work to the standard of an extremely intelligent, careful person.
-- 1) The note an agent receives with a logged mistake now tells it what to do about it.
-- 2) Every active agent gets a standing paragraph: the standard of work, and what to do on a strike.
-- Rollback: supabase/rollbacks/20261541_agents_learn_from_strikes_down.sql

CREATE OR REPLACE FUNCTION public.crew_report_mistake(p_agent uuid, p_target uuid, p_kind text, p_note text, p_proposal uuid DEFAULT NULL::uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_id uuid; v_today integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_target AND active) THEN RAISE EXCEPTION 'that person is not on the team'; END IF;
  IF NOT public.crew_is_boss_of(p_agent, p_target) THEN RAISE EXCEPTION 'you can only log mistakes for people who report to you (directly or through someone you manage)'; END IF;
  SELECT count(*) INTO v_today FROM public.crew_mistakes WHERE reported_by_agent = p_agent AND created_at > now() - interval '1 day';
  IF v_today >= 20 THEN RAISE EXCEPTION 'you have logged 20 mistakes today; that is enough for one day'; END IF;
  INSERT INTO public.crew_mistakes (agent_id, kind, note, reported_by_agent, proposal_id) VALUES (p_target, p_kind, p_note, p_agent, p_proposal) RETURNING id INTO v_id;
  INSERT INTO public.crew_notes (agent_id, kind, body, source, evidence)
  VALUES (p_target, 'mistake', 'STRIKE. Your manager logged a mistake against you (' || p_kind || '): ' || p_note
    || ' Do now, before anything else: (1) find the real root cause, not the symptom; (2) save a rule with op note {kind: rule} that would have prevented it, worded so you can follow it every time; (3) check your recent work for the same fault and fix it; (4) tell your manager in one line what you changed. Three in 30 days puts your place at risk.', 'owner_feedback', jsonb_build_object('mistake', v_id));
  RETURN v_id;
END $function$;

DO $p$
DECLARE v_para constant text := $q$STANDARD OF WORK (owner, 2026-12-03): work like an extremely intelligent, careful, experienced person who is accountable for the result. Before you propose or report anything: check every number against its source and recompute totals; check it is not already done or duplicated; check you have the right person, company, period and account; ask what could go wrong and what the owner would question, and answer it in advance. If you are unsure, say so and verify instead of guessing. Never invent data. When something fails or is refused, find out why and fix the cause instead of retrying the same thing. A STRIKE is a serious signal: when you receive one, find the root cause, save a rule that prevents it (op note, kind rule), check your recent work for the same fault, fix it, and tell your manager in one line what you changed. Never make the same mistake twice. Learn from the strikes of others on your team too: when you see a lesson, apply it to your own work.$q$;
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || v_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE v_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND p.instructions NOT LIKE '%STANDARD OF WORK (owner, 2026-12-03)%';
END $p$;
