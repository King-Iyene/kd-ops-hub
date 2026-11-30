-- Rolls back 20261513: the account is no longer recorded on the wake, and the status has no "recent" list.
DO $r$
DECLARE d text;
BEGIN
  -- crew_claim_wakes as in 20261512 (the account key from the live join)
  EXECUTE $f$
  CREATE OR REPLACE FUNCTION public.crew_claim_wakes(p_agent uuid, p_max integer DEFAULT 6) RETURNS jsonb
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $b$
  DECLARE v jsonb; v_active uuid := (SELECT active_claude_account FROM public.crew_settings WHERE id);
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can collect the waiting tasks'; END IF;
    WITH c AS (
      UPDATE public.crew_wake_queue q SET status = 'fired', fired_at = now(), attempts = q.attempts + 1
      WHERE q.id IN (SELECT w.id FROM public.crew_wake_queue w WHERE w.status = 'pending' AND w.attempts < 4 ORDER BY (w.source = 'owner') DESC, w.created_at LIMIT greatest(1, least(p_max, 12)) FOR UPDATE SKIP LOCKED)
      RETURNING q.id, q.agent_id, q.reason, q.depth, q.source
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', a.slug, 'name', a.name, 'role', a.role, 'reason', c.reason, 'depth', c.depth, 'source', c.source,
                                                 'model', p.model, 'effort', p.effort, 'account', ca.profile)), '[]'::jsonb)
      INTO v FROM c JOIN public.crew_agents a ON a.id = c.agent_id LEFT JOIN public.crew_agent_private p ON p.agent_id = a.id
           LEFT JOIN public.crew_claude_accounts ca ON ca.id = coalesce(p.claude_account, v_active) AND ca.signed_in;
    RETURN v;
  END $b$ $f$;
END $r$;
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
        FROM public.crew_claude_accounts a), '[]'::jsonb));
END $$;
ALTER TABLE public.crew_wake_queue DROP COLUMN IF EXISTS account;
