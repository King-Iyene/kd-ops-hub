-- Claude accounts, part 3: adding an account opens its sign-in at once (no separate button needed), and a sign-in request stays valid for 30 minutes
-- (it was 10: too short when the daemon is restarted after the account was added).
-- Rollback: supabase/rollbacks/20261512_crew_claude_signin_auto_down.sql
CREATE OR REPLACE FUNCTION public.crew_add_claude_account(p_name text, p_profile text, p_email text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can add a Claude account'; END IF;
  INSERT INTO public.crew_claude_accounts (name, profile, email, login_requested_at) VALUES (btrim(p_name), lower(btrim(p_profile)), nullif(btrim(coalesce(p_email, '')), ''), now()) RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'an account with that name or key already exists';
END $$;

CREATE OR REPLACE FUNCTION public.crew_claude_sync(p_agent uuid, p_reports jsonb DEFAULT '[]'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r jsonb;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active AND role = 'cfo') THEN RAISE EXCEPTION 'only the CFO key can sync the Claude accounts'; END IF;
  IF jsonb_typeof(coalesce(p_reports, '[]'::jsonb)) <> 'array' THEN RAISE EXCEPTION 'reports must be a list'; END IF;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p_reports, '[]'::jsonb)) LOOP
    UPDATE public.crew_claude_accounts SET
      signed_in = coalesce((r ->> 'signed_in')::boolean, false),
      signed_in_as = CASE WHEN coalesce((r ->> 'signed_in')::boolean, false) THEN left(nullif(r ->> 'email', ''), 120) END,
      checked_at = now(),
      login_requested_at = CASE WHEN coalesce((r ->> 'signed_in')::boolean, false) THEN NULL ELSE login_requested_at END
    WHERE profile = r ->> 'profile';
  END LOOP;
  RETURN jsonb_build_object(
    'accounts', coalesce((SELECT jsonb_agg(jsonb_build_object('profile', a.profile, 'email', a.email) ORDER BY a.created_at) FROM public.crew_claude_accounts a), '[]'::jsonb),
    'login_requests', coalesce((SELECT jsonb_agg(jsonb_build_object('profile', a.profile, 'email', a.email)) FROM public.crew_claude_accounts a
                                 WHERE a.login_requested_at IS NOT NULL AND a.login_requested_at > now() - interval '30 minutes' AND NOT a.signed_in), '[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.crew_claude_sync(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_claude_sync(uuid, jsonb) TO service_role;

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

-- the accounts that were added before this and are not signed in yet: ask for their sign-in now (the daemon opens it when it next runs)
UPDATE public.crew_claude_accounts SET login_requested_at = now() WHERE NOT signed_in;
