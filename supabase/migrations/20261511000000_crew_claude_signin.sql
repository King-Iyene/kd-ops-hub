-- Claude accounts, part 2: the sign-in starts from Crew HQ and the screen says whether it worked.
-- Before: "Add" only created a label; the real sign-in was a command on the PC, and an account that was not signed in could still be switched to (it then silently ran
-- on the PC's normal login). Now:
--   * an account has the email you sign in with (optional, to fill the login page), a "sign in" request, and the sign-in state that the daemon on the PC reports
--     (it asks Claude Code, per account folder, whether it is logged in);
--   * pressing "Sign in" asks the daemon to open Claude's own login page on the PC for that account (you log in there with your email: no tokens pass through KDOps);
--   * "Use this" is refused until the account is signed in; a task is only given an account key once it is signed in.
-- Nothing secret is stored: a row is a name, an email address, a folder key and a yes/no.
-- Rollback: supabase/rollbacks/20261511_crew_claude_signin_down.sql
ALTER TABLE public.crew_claude_accounts ADD COLUMN IF NOT EXISTS email text CHECK (email IS NULL OR (char_length(email) <= 120 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
ALTER TABLE public.crew_claude_accounts ADD COLUMN IF NOT EXISTS signed_in boolean NOT NULL DEFAULT false;
ALTER TABLE public.crew_claude_accounts ADD COLUMN IF NOT EXISTS signed_in_as text;
ALTER TABLE public.crew_claude_accounts ADD COLUMN IF NOT EXISTS checked_at timestamptz;
ALTER TABLE public.crew_claude_accounts ADD COLUMN IF NOT EXISTS login_requested_at timestamptz;

DROP FUNCTION IF EXISTS public.crew_add_claude_account(text, text);
CREATE OR REPLACE FUNCTION public.crew_add_claude_account(p_name text, p_profile text, p_email text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can add a Claude account'; END IF;
  INSERT INTO public.crew_claude_accounts (name, profile, email) VALUES (btrim(p_name), lower(btrim(p_profile)), nullif(btrim(coalesce(p_email, '')), '')) RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'an account with that name or key already exists';
END $$;

-- the owner presses "Sign in": the daemon on the PC picks the request up and opens Claude's login for this account
CREATE OR REPLACE FUNCTION public.crew_request_claude_login(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can sign an account in'; END IF;
  UPDATE public.crew_claude_accounts SET login_requested_at = now() WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'no such account'; END IF;
END $$;

-- the daemon (with Hale's key only) reports each account's sign-in state and collects the sign-in requests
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
                                 WHERE a.login_requested_at IS NOT NULL AND a.login_requested_at > now() - interval '10 minutes' AND NOT a.signed_in), '[]'::jsonb));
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
        'checked_at', a.checked_at, 'login_pending', (a.login_requested_at IS NOT NULL AND a.login_requested_at > now() - interval '10 minutes' AND NOT a.signed_in)) ORDER BY a.created_at)
        FROM public.crew_claude_accounts a), '[]'::jsonb));
END $$;

-- "Use this" only for an account that is signed in (null = the PC's normal login, always allowed)
CREATE OR REPLACE FUNCTION public.crew_use_claude_account(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can switch the Claude account'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.crew_claude_accounts WHERE id = p_id) THEN RAISE EXCEPTION 'no such account'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.crew_claude_accounts WHERE id = p_id AND signed_in) THEN RAISE EXCEPTION 'sign this account in first (press Sign in: the login opens on the PC)'; END IF;
  UPDATE public.crew_settings SET active_claude_account = p_id WHERE id AND active_claude_account IS DISTINCT FROM p_id;
END $$;

-- a task is only handed an account that is signed in (otherwise it runs on the PC's normal login, as before)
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
         LEFT JOIN public.crew_claude_accounts ca ON ca.id = coalesce(p.claude_account, v_active) AND ca.signed_in;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.crew_claim_wakes(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_claim_wakes(uuid, integer) TO service_role;

REVOKE ALL ON FUNCTION public.crew_add_claude_account(text, text, text), public.crew_request_claude_login(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_add_claude_account(text, text, text), public.crew_request_claude_login(uuid) TO authenticated;
