-- Proof of which Claude account a task was handed: crew_claim_wakes writes the account key it gives the daemon onto the wake itself, and the Claude accounts card
-- shows the last tasks with their account ("Hale on NDI Account, 3 minutes ago"). No account (null) means the PC's normal login.
-- Rollback: supabase/rollbacks/20261513_crew_wake_account_record_down.sql
ALTER TABLE public.crew_wake_queue ADD COLUMN IF NOT EXISTS account text;

CREATE OR REPLACE FUNCTION public.crew_claim_wakes(p_agent uuid, p_max integer DEFAULT 6) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v jsonb; v_active uuid := (SELECT active_claude_account FROM public.crew_settings WHERE id);
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can collect the waiting tasks'; END IF;
  WITH c AS (
    UPDATE public.crew_wake_queue q SET status = 'fired', fired_at = now(), attempts = q.attempts + 1,
      account = (SELECT ca.profile FROM public.crew_agent_private pp LEFT JOIN public.crew_claude_accounts ca ON ca.id = coalesce(pp.claude_account, v_active) AND ca.signed_in WHERE pp.agent_id = q.agent_id)
    WHERE q.id IN (SELECT w.id FROM public.crew_wake_queue w WHERE w.status = 'pending' AND w.attempts < 4 ORDER BY (w.source = 'owner') DESC, w.created_at LIMIT greatest(1, least(p_max, 12)) FOR UPDATE SKIP LOCKED)
    RETURNING q.id, q.agent_id, q.reason, q.depth, q.source, q.account
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', a.slug, 'name', a.name, 'role', a.role, 'reason', c.reason, 'depth', c.depth, 'source', c.source,
                                               'model', p.model, 'effort', p.effort, 'account', c.account)), '[]'::jsonb)
    INTO v FROM c JOIN public.crew_agents a ON a.id = c.agent_id LEFT JOIN public.crew_agent_private p ON p.agent_id = a.id;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.crew_claim_wakes(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_claim_wakes(uuid, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.crew_claude_accounts_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can see the Claude accounts'; END IF;
  RETURN jsonb_build_object(
    'active', (SELECT active_claude_account FROM public.crew_settings WHERE id),
    'accounts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'profile', a.profile, 'email', a.email, 'signed_in', a.signed_in, 'signed_in_as', a.signed_in_as,
        'checked_at', a.checked_at, 'login_pending', (a.login_requested_at IS NOT NULL AND a.login_requested_at > now() - interval '30 minutes' AND NOT a.signed_in)) ORDER BY a.created_at)
        FROM public.crew_claude_accounts a), '[]'::jsonb),
    'recent', coalesce((SELECT jsonb_agg(jsonb_build_object('agent', r.name, 'account', r.account, 'at', r.fired_at) ORDER BY r.fired_at DESC)
        FROM (SELECT ag.name, q.account, q.fired_at FROM public.crew_wake_queue q JOIN public.crew_agents ag ON ag.id = q.agent_id WHERE q.status = 'fired' AND q.fired_at IS NOT NULL ORDER BY q.fired_at DESC LIMIT 5) r), '[]'::jsonb));
END $$;
