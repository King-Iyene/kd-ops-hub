-- Rolls back 20261511: back to the label-only accounts of 20261510 (no sign-in state, "Use this" always allowed, tasks get the account key whether or not it is signed in).
DROP FUNCTION IF EXISTS public.crew_claude_sync(uuid, jsonb), public.crew_request_claude_login(uuid), public.crew_add_claude_account(text, text, text);
CREATE OR REPLACE FUNCTION public.crew_add_claude_account(p_name text, p_profile text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can add a Claude account'; END IF;
  INSERT INTO public.crew_claude_accounts (name, profile) VALUES (btrim(p_name), lower(btrim(p_profile))) RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'an account with that name or key already exists';
END $$;
GRANT EXECUTE ON FUNCTION public.crew_add_claude_account(text, text) TO authenticated;
CREATE OR REPLACE FUNCTION public.crew_claude_accounts_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can see the Claude accounts'; END IF;
  RETURN jsonb_build_object('active', (SELECT active_claude_account FROM public.crew_settings WHERE id),
    'accounts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'profile', a.profile) ORDER BY a.created_at) FROM public.crew_claude_accounts a), '[]'::jsonb));
END $$;
CREATE OR REPLACE FUNCTION public.crew_use_claude_account(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can switch the Claude account'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.crew_claude_accounts WHERE id = p_id) THEN RAISE EXCEPTION 'no such account'; END IF;
  UPDATE public.crew_settings SET active_claude_account = p_id WHERE id AND active_claude_account IS DISTINCT FROM p_id;
END $$;
CREATE OR REPLACE FUNCTION public.crew_claim_wakes(p_agent uuid, p_max integer DEFAULT 6) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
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
         LEFT JOIN public.crew_claude_accounts ca ON ca.id = coalesce(p.claude_account, v_active);
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.crew_claim_wakes(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_claim_wakes(uuid, integer) TO service_role;
ALTER TABLE public.crew_claude_accounts DROP COLUMN IF EXISTS email, DROP COLUMN IF EXISTS signed_in, DROP COLUMN IF EXISTS signed_in_as, DROP COLUMN IF EXISTS checked_at, DROP COLUMN IF EXISTS login_requested_at;
