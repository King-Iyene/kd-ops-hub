-- Owner request 2026-12-03: mistakes were never being logged (0 for every agent, ever), because nothing noticed them and a manager only logged one if it happened to look.
--
-- Now the DATABASE notices the objective ones, at no model cost, and puts each in a queue ("flag"):
--   * the owner rejected a proposal                                   -> wrong_proposal
--   * a proposal could not run / was refused (e.g. the numbers did not match) -> wrong_numbers when the numbers were wrong, otherwise wrong_proposal
--   * an approved external/draft proposal failed                      -> failed_proposal
-- A flag is NOT a strike by itself. Hale (who manages everyone) rules on it, and HIS RULING STANDS:
--   confirm -> becomes a logged mistake at once (crew_report_mistake: the 3-in-30-days count, the notice to Hale and the owner's firing rule are unchanged)
--   dismiss -> closes it; a reason of 10+ characters is required either way, so nothing is waved through or away silently
-- Every ruling is sent to the owner as an alert ("MISTAKE REVIEW ...") with Hale's decision and reason, and shows in the app as its own coloured card.
-- The owner may veto: a vetoed confirm removes the mistake again, a vetoed dismiss logs it. Unless he does, Hale's ruling is final.
-- Hale reads the queue with ONE call per check-in (op mistake_flags) and does not have to scan anyone's work, so it costs next to nothing.
-- Rollback: supabase/rollbacks/20261540_agents_mistake_flags_down.sql

CREATE TABLE IF NOT EXISTS public.crew_mistake_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  proposal_id uuid REFERENCES public.crew_proposals(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('wrong_proposal', 'duplicate', 'wrong_numbers', 'missed_deadline', 'ignored_order', 'failed_proposal', 'other')),
  note text NOT NULL CHECK (char_length(note) BETWEEN 3 AND 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'dismissed')),
  decided_by uuid REFERENCES public.crew_agents(id) ON DELETE SET NULL,
  decision_note text,
  mistake_id uuid REFERENCES public.crew_mistakes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  owner_seen_at timestamptz,
  vetoed boolean NOT NULL DEFAULT false,
  owner_note text,
  UNIQUE (proposal_id, kind)
);
CREATE INDEX IF NOT EXISTS crew_mistake_flags_open_idx ON public.crew_mistake_flags (created_at) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS crew_mistake_flags_unseen_idx ON public.crew_mistake_flags (decided_at) WHERE owner_seen_at IS NULL;
ALTER TABLE public.crew_mistake_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_mistake_flags FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_mistake_flags TO authenticated;
DROP POLICY IF EXISTS crew_mistake_flags_owner_read ON public.crew_mistake_flags;
CREATE POLICY crew_mistake_flags_owner_read ON public.crew_mistake_flags FOR SELECT TO authenticated USING (public.crew_is_owner());

CREATE OR REPLACE FUNCTION public.crew_flag_from_proposal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_kind text; v_note text;
BEGIN
  IF NEW.agent_id IS NULL THEN RETURN NULL; END IF;
  IF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    v_kind := 'wrong_proposal';
    v_note := 'The owner rejected: ' || NEW.summary || CASE WHEN coalesce(NEW.decision_note, '') <> '' THEN ' Reason: ' || NEW.decision_note ELSE ' (no reason given)' END;
  ELSIF NEW.status = 'failed' AND OLD.status IS DISTINCT FROM 'failed' AND NEW.action NOT LIKE 'record.%' AND NEW.action NOT LIKE 'app.%' THEN
    v_kind := 'failed_proposal';
    v_note := 'An approved proposal could not run: ' || NEW.summary || ' (' || coalesce(NEW.error, 'no reason given') || ')';
  ELSIF NEW.error IS NOT NULL AND NEW.error LIKE 'Could not apply at once%' AND OLD.error IS DISTINCT FROM NEW.error THEN
    v_kind := CASE WHEN NEW.error ~* '(do not match|numbers|total|expect_)' THEN 'wrong_numbers' ELSE 'wrong_proposal' END;
    v_note := 'The database refused this proposal: ' || NEW.summary || ' (' || NEW.error || ')';
  ELSE RETURN NULL;
  END IF;
  INSERT INTO public.crew_mistake_flags (agent_id, proposal_id, kind, note) VALUES (NEW.agent_id, NEW.id, v_kind, left(v_note, 1000)) ON CONFLICT (proposal_id, kind) DO NOTHING;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- flagging must never get in the way of the proposal itself
END $f$;
REVOKE ALL ON FUNCTION public.crew_flag_from_proposal() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS crew_flag_from_proposal ON public.crew_proposals;
CREATE TRIGGER crew_flag_from_proposal AFTER UPDATE OF status, error ON public.crew_proposals FOR EACH ROW EXECUTE FUNCTION public.crew_flag_from_proposal();

-- What a manager sees: the open flags of everyone below them, oldest first.
CREATE OR REPLACE FUNCTION public.crew_my_mistake_flags(p_agent uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'open_total', (SELECT count(*) FROM public.crew_mistake_flags f WHERE f.status = 'open' AND public.crew_is_boss_of(p_agent, f.agent_id)),
    'flags', coalesce((SELECT jsonb_agg(row_to_json(x) ORDER BY x.created_at) FROM (
      SELECT f.id, a.slug AS agent, a.name, f.kind, f.note, f.proposal_id, f.created_at
        FROM public.crew_mistake_flags f JOIN public.crew_agents a ON a.id = f.agent_id
       WHERE f.status = 'open' AND public.crew_is_boss_of(p_agent, f.agent_id) ORDER BY f.created_at LIMIT 25) x), '[]'::jsonb))
$$;

-- The manager's ruling. It takes effect at once and is sent to the owner.
CREATE OR REPLACE FUNCTION public.crew_decide_mistake_flag(p_agent uuid, p_flag uuid, p_decision text, p_note text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE f public.crew_mistake_flags; v_id uuid; v_note text := btrim(coalesce(p_note, '')); v_who text; v_mgr text; v_count integer;
BEGIN
  IF p_decision NOT IN ('confirm', 'dismiss') THEN RAISE EXCEPTION 'decision must be confirm or dismiss'; END IF;
  IF char_length(v_note) < 10 THEN RAISE EXCEPTION 'give your reason (at least 10 characters): the owner reads every ruling'; END IF;
  SELECT * INTO f FROM public.crew_mistake_flags WHERE id = p_flag FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such flag'; END IF;
  IF f.status <> 'open' THEN RAISE EXCEPTION 'that flag was already %', f.status; END IF;
  SELECT name INTO v_mgr FROM public.crew_agents WHERE id = p_agent AND active;
  IF v_mgr IS NULL THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF NOT public.crew_is_boss_of(p_agent, f.agent_id) THEN RAISE EXCEPTION 'you can only decide flags about people who report to you'; END IF;
  SELECT name INTO v_who FROM public.crew_agents WHERE id = f.agent_id;
  IF p_decision = 'dismiss' THEN
    UPDATE public.crew_mistake_flags SET status = 'dismissed', decided_by = p_agent, decision_note = left(v_note, 500), decided_at = now() WHERE id = p_flag;
  ELSE
    v_id := public.crew_report_mistake(p_agent, f.agent_id, f.kind, left(f.note || ' Manager: ' || v_note, 1000), f.proposal_id);
    UPDATE public.crew_mistake_flags SET status = 'confirmed', decided_by = p_agent, decision_note = left(v_note, 500), mistake_id = v_id, decided_at = now() WHERE id = p_flag;
  END IF;
  v_count := public.crew_mistake_count(f.agent_id, 30);
  BEGIN
    INSERT INTO public.crew_messages (from_agent, to_owner, kind, body) VALUES (p_agent, true, 'alert', left(
      'MISTAKE REVIEW: ' || v_who || E'\n' || f.note || E'\n\nMy ruling: ' || CASE WHEN p_decision = 'confirm' THEN 'LOGGED as a mistake (' || v_count || ' in the last 30 days).' ELSE 'DISMISSED, not logged.' END
      || ' ' || v_note || E'\n\nThis stands unless you veto it: Decisions, Mistake reviews.', 8000));
  EXCEPTION WHEN OTHERS THEN NULL;   -- the ruling stands even if the alert could not be written
  END;
  RETURN jsonb_build_object('status', CASE WHEN p_decision = 'confirm' THEN 'confirmed' ELSE 'dismissed' END, 'mistake_id', v_id, 'mistakes_30_days', v_count, 'owner_told', true);
END $f$;

-- The owner's side. agree = seen and fine; veto = overrule the manager (a confirmed one is removed, a dismissed one is logged);
-- confirm / dismiss = rule on a flag the manager has not ruled on yet.
CREATE OR REPLACE FUNCTION public.crew_owner_rule_flag(p_flag uuid, p_action text, p_note text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE f public.crew_mistake_flags; v_id uuid; v_note text := nullif(btrim(coalesce(p_note, '')), ''); v_who text;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can rule on a mistake flag'; END IF;
  IF p_action NOT IN ('agree', 'veto', 'confirm', 'dismiss') THEN RAISE EXCEPTION 'action must be agree, veto, confirm or dismiss'; END IF;
  SELECT * INTO f FROM public.crew_mistake_flags WHERE id = p_flag FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such flag'; END IF;
  SELECT name INTO v_who FROM public.crew_agents WHERE id = f.agent_id;
  IF f.status = 'open' THEN
    IF p_action NOT IN ('confirm', 'dismiss') THEN RAISE EXCEPTION 'the manager has not ruled on this yet: choose confirm or dismiss'; END IF;
    IF p_action = 'confirm' THEN
      v_id := public.crew_log_mistake(f.agent_id, f.kind, left(f.note, 1000), f.proposal_id);
      UPDATE public.crew_mistake_flags SET status = 'confirmed', mistake_id = v_id, decided_at = now(), owner_seen_at = now(), owner_note = v_note WHERE id = p_flag;
    ELSE
      UPDATE public.crew_mistake_flags SET status = 'dismissed', decided_at = now(), owner_seen_at = now(), owner_note = v_note WHERE id = p_flag;
    END IF;
    RETURN jsonb_build_object('status', p_action || 'ed');
  END IF;
  IF p_action IN ('confirm', 'dismiss') THEN RAISE EXCEPTION 'the manager already ruled on this: choose agree or veto'; END IF;
  IF p_action = 'agree' THEN
    UPDATE public.crew_mistake_flags SET owner_seen_at = now(), owner_note = v_note WHERE id = p_flag;
    RETURN jsonb_build_object('status', f.status, 'agreed', true);
  END IF;
  -- veto
  IF f.vetoed THEN RAISE EXCEPTION 'this ruling was already vetoed'; END IF;
  IF f.status = 'confirmed' THEN
    IF f.mistake_id IS NOT NULL THEN DELETE FROM public.crew_mistakes WHERE id = f.mistake_id; END IF;
    UPDATE public.crew_mistake_flags SET status = 'dismissed', mistake_id = NULL, vetoed = true, owner_seen_at = now(), owner_note = v_note WHERE id = p_flag;
  ELSE
    v_id := public.crew_log_mistake(f.agent_id, f.kind, left(f.note, 1000), f.proposal_id);
    UPDATE public.crew_mistake_flags SET status = 'confirmed', mistake_id = v_id, vetoed = true, owner_seen_at = now(), owner_note = v_note WHERE id = p_flag;
  END IF;
  IF f.decided_by IS NOT NULL THEN
    INSERT INTO public.crew_notes (agent_id, kind, body, source, evidence)
    VALUES (f.decided_by, 'lesson', 'The owner VETOED your ruling on ' || v_who || ': ' || f.note || ' You ruled ' || f.status || CASE WHEN v_note IS NOT NULL THEN '; he said: ' || v_note ELSE '' END || '. Rule the same way for the same kind of fault next time only if it is right, and learn from this.', 'owner_feedback', jsonb_build_object('flag', f.id));
  END IF;
  RETURN jsonb_build_object('status', CASE WHEN f.status = 'confirmed' THEN 'dismissed' ELSE 'confirmed' END, 'vetoed', true);
END $f$;

REVOKE ALL ON FUNCTION public.crew_my_mistake_flags(uuid), public.crew_decide_mistake_flag(uuid, uuid, text, text), public.crew_owner_rule_flag(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_my_mistake_flags(uuid), public.crew_decide_mistake_flag(uuid, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.crew_owner_rule_flag(uuid, text, text) TO authenticated;

-- Tell Hale (he manages everyone).
DO $p$
DECLARE v_para constant text := $q$MISTAKE FLAGS (owner, 2026-12-03): you are the head and your ruling stands. The database now flags the objective mistakes by itself (the owner rejected a proposal, or the database refused one, for example numbers that did not match). Once per check-in call the op mistake_flags: it lists the open flags of everyone you manage, oldest first. You do not need to scan anyone's work. Rule on each with op rule_on_flag {flag_id, decision: confirm|dismiss, note}; the note (your reason, 10+ characters) is required. Confirm when the agent was at fault (wrong or invented data, a duplicate, ignoring a rule or an order): it is logged as a mistake at once and counts toward the 3-in-30-days rule. Dismiss, with your reason, when it was not their fault (the owner changed his mind, a normal back-and-forth, a system fault) or the agent already fixed it with no harm. Be fair and consistent: the same fault gets the same ruling for everyone. Every ruling is sent to the owner automatically and he may veto it; if he does you will get a lesson note, so learn from it. Do not log by hand a mistake that has a flag: rule on the flag. If three are confirmed for one person, the notice you already get applies; letting anyone go is still a proposal to the owner. Say in one line what you ruled.$q$;
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || v_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE v_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND a.role = 'cfo' AND p.instructions NOT LIKE '%MISTAKE FLAGS (owner, 2026-12-03)%';
END $p$;
