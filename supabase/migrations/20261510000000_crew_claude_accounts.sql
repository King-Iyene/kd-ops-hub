-- Claude accounts for the crew: sign in to each Claude account ONCE on the PC (each in its own folder, so the owner's own Claude Code login is never touched),
-- then choose in Crew HQ which account the agents use, for everyone or per agent. No tokens, no API keys and no passwords are ever stored here: a row is only a
-- name and the short key of that account's sign-in folder on the PC. The daemon is handed the key with each task and runs Claude Code with that folder.
--   * crew_claude_accounts: name + profile key. Owner-only reads; changes only through the functions below.
--   * crew_settings.active_claude_account: the account everyone uses (null = the PC's normal login, as before).
--   * crew_agent_private.claude_account: an agent's own account (null = follow the active one).
--   * crew_claim_wakes hands each task its account key.
-- Rollback: supabase/rollbacks/20261510_crew_claude_accounts_down.sql
CREATE TABLE IF NOT EXISTS public.crew_claude_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (char_length(btrim(name)) BETWEEN 2 AND 40),
  profile text NOT NULL UNIQUE CHECK (profile ~ '^[a-z][a-z0-9-]{1,24}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.crew_claude_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_claude_accounts_owner ON public.crew_claude_accounts;
CREATE POLICY crew_claude_accounts_owner ON public.crew_claude_accounts FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_claude_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_claude_accounts TO authenticated;
GRANT ALL ON public.crew_claude_accounts TO service_role;

ALTER TABLE public.crew_settings ADD COLUMN IF NOT EXISTS active_claude_account uuid REFERENCES public.crew_claude_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.crew_agent_private ADD COLUMN IF NOT EXISTS claude_account uuid REFERENCES public.crew_claude_accounts(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.crew_claude_accounts_status() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can see the Claude accounts'; END IF;
  RETURN jsonb_build_object(
    'active', (SELECT active_claude_account FROM public.crew_settings WHERE id),
    'accounts', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'profile', a.profile) ORDER BY a.created_at) FROM public.crew_claude_accounts a), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.crew_add_claude_account(p_name text, p_profile text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can add a Claude account'; END IF;
  INSERT INTO public.crew_claude_accounts (name, profile) VALUES (btrim(p_name), lower(btrim(p_profile))) RETURNING id INTO v_id;
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'an account with that name or key already exists';
END $$;

CREATE OR REPLACE FUNCTION public.crew_remove_claude_account(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can remove a Claude account'; END IF;
  DELETE FROM public.crew_claude_accounts WHERE id = p_id;   -- the active choice and any agent's choice fall back to "follow the PC's login" (on delete set null)
END $$;

-- p_id null = the PC's normal login (as before)
CREATE OR REPLACE FUNCTION public.crew_use_claude_account(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can switch the Claude account'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.crew_claude_accounts WHERE id = p_id) THEN RAISE EXCEPTION 'no such account'; END IF;
  UPDATE public.crew_settings SET active_claude_account = p_id WHERE id AND active_claude_account IS DISTINCT FROM p_id;
END $$;

-- p_id null = follow the active account
CREATE OR REPLACE FUNCTION public.crew_set_agent_claude_account(p_agent uuid, p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can change an agent''s Claude account'; END IF;
  IF p_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.crew_claude_accounts WHERE id = p_id) THEN RAISE EXCEPTION 'no such account'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent) THEN RAISE EXCEPTION 'no such agent'; END IF;
  UPDATE public.crew_agent_private SET claude_account = p_id, updated_at = now() WHERE agent_id = p_agent AND claude_account IS DISTINCT FROM p_id;
END $$;
REVOKE ALL ON FUNCTION public.crew_claude_accounts_status(), public.crew_add_claude_account(text, text), public.crew_remove_claude_account(uuid), public.crew_use_claude_account(uuid), public.crew_set_agent_claude_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_claude_accounts_status(), public.crew_add_claude_account(text, text), public.crew_remove_claude_account(uuid), public.crew_use_claude_account(uuid), public.crew_set_agent_claude_account(uuid, uuid) TO authenticated;

-- crew_claim_wakes (20261508) plus each task's account key (the agent's own account, else the active one, else null = the PC's normal login)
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
