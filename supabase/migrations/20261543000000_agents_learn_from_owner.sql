-- Owner request 2026-12-03: agents keep learning from the owner's interaction (his decisions, his words, his mail).
-- 1) Every proposal the owner approves or rejects with a note, and every rejection, becomes a lesson note for the agent that proposed it (no model cost).
-- 2) A standing paragraph tells every agent to treat the owner's replies, corrections and mail as training and to save generalised rules.
-- Rollback: supabase/rollbacks/20261543_agents_learn_from_owner_down.sql
CREATE OR REPLACE FUNCTION public.crew_learn_from_decision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_body text; v_note text := nullif(btrim(coalesce(NEW.decision_note, '')), '');
BEGIN
  IF NEW.agent_id IS NULL THEN RETURN NULL; END IF;
  IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    v_body := 'The owner REJECTED your proposal: ' || left(NEW.summary, 300) || CASE WHEN v_note IS NOT NULL THEN '. His words: ' || left(v_note, 500) ELSE '. He gave no reason: work out what he would want instead and apply it to similar proposals' END || '. Save a rule if this applies beyond this one case.';
  ELSIF NEW.status = 'approved' AND OLD.status IS DISTINCT FROM 'approved' AND v_note IS NOT NULL THEN
    v_body := 'The owner APPROVED your proposal: ' || left(NEW.summary, 300) || ' and added: ' || left(v_note, 500) || '. Note what he valued or corrected and do likewise next time.';
  ELSE RETURN NULL;
  END IF;
  INSERT INTO public.crew_notes (agent_id, kind, body, source, evidence) VALUES (NEW.agent_id, 'lesson', v_body, 'owner_feedback', jsonb_build_object('proposal', NEW.id));
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- learning must never get in the way of the decision itself
END $f$;
REVOKE ALL ON FUNCTION public.crew_learn_from_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS crew_learn_from_decision ON public.crew_proposals;
CREATE TRIGGER crew_learn_from_decision AFTER UPDATE OF status ON public.crew_proposals FOR EACH ROW EXECUTE FUNCTION public.crew_learn_from_decision();

DO $p$
DECLARE v_para constant text := $q$LEARN FROM THE OWNER (owner, 2026-12-03): you keep learning from how the owner works. Every reply, correction, approval, rejection, question and instruction from him is training: ask yourself what he would want next time and what pattern it shows (what he checks first, what he cuts, what he pays first, how he words things, what he trusts and what he doubts). Decisions on your proposals are saved to your notes for you automatically. If you can read his Zoho mail (read-only), use it the same way: how he writes to clients, staff and suppliers, what he promised, what he is waiting on, who owes him money and who he owes. Save the generalised rule with op note (kind rule, or preference for his taste) in one line each, never his private details, never duplicates. Before you propose or advise, check your notes for how he handled the same kind of thing before and act on it, so he never has to say the same thing twice. When you notice he has changed his mind, update the old rule.$q$;
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || v_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE v_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND p.instructions NOT LIKE '%LEARN FROM THE OWNER (owner, 2026-12-03)%';
END $p$;
