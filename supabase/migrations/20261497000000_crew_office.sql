-- Crew and Zoho Sheet, Docs and Meeting: agents can READ a native Zoho Sheet, READ a Zoho Writer document, READ meetings and who attended, and CREATE a Zoho Writer
-- document only when the owner approves it. No downloads, nothing by hand: one Zoho sign-in (an Agent connection of kind 'zoho_office') does it all.
--   * agent_connections.kind accepts 'zoho_office' (the Zoho sign-in is the one the Cliq connections already use; only the permissions asked for differ).
--   * crew_office_reads: the owner-visible log of every read and every created document (agent, what, how much, when, result).
--   * crew_office_read_reserve / _finish: the rules for the gateway ops sheet_read, doc_read and zoho_meetings (an active agent, a connected Zoho connection,
--     20 sheet reads, 20 document reads and 12 meeting reads per agent per hour). The text of a refusal is plain.
--   * Drive actions: provider 'zoho_writer' is valid for drive.create ONLY (never update, trash or delete), title up to 255 characters, text up to 50,000
--     characters, owner approval forced, risk at least medium (the existing trigger crew_check_drive_proposal).
--   * crew_doc_create_reserve: the rules for the gateway op doc_create_approved: the proposal must be APPROVED by the owner, be this agent's own, be a Zoho Writer
--     create and not be executed yet; a claim stops a second creation; a document with the same title in the same folder is not created twice.
--   * Only the operations and task team may use any of it: crew_office_tool_slugs (ops_head Henry, people_head Margaret, cfo Hale; the owner edits it with
--     crew_set_office_agents). Everyone else gets a plain refusal, from the database, for reads and for proposing a Zoho Writer document.
--   * One short sentence for the agents in the 'who-to-ask' company knowledge, and the reporting line there (Margaret reports to Henry, Henry to Hale).
-- Rollback: supabase/rollbacks/20261497_crew_office_down.sql

-- 1. the new kind of connection ------------------------------------------------------------------------------------------------------------------------
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'public.agent_connections'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%kind%' LOOP
    EXECUTE format('ALTER TABLE public.agent_connections DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE public.agent_connections ADD CONSTRAINT agent_connections_kind_check
  CHECK (kind IN ('cliq', 'slack', 'email', 'webhook', 'n8n', 'whatsapp', 'api', 'discord', 'teams', 'gchat', 'telegram', 'zoho_office'));

-- 2. the log -----------------------------------------------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_office_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  connection_id uuid REFERENCES public.agent_connections(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('sheet', 'doc', 'meeting', 'doc_create')),
  resource text,                 -- the file or meeting id (never a link, never content)
  detail text,                   -- the worksheet name, or the title of a created document
  item_count integer NOT NULL DEFAULT 0,   -- rows, characters, meetings
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'ok', 'failed', 'refused')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crew_office_reads_agent_idx ON public.crew_office_reads (agent_id, kind, created_at DESC);
ALTER TABLE public.crew_office_reads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_office_reads_owner ON public.crew_office_reads;
CREATE POLICY crew_office_reads_owner ON public.crew_office_reads FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_office_reads FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_office_reads TO authenticated;
GRANT ALL ON public.crew_office_reads TO service_role;

-- 2b. who may use these tools: one small table the owner edits ---------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crew_office_tool_slugs (slug text PRIMARY KEY CHECK (slug ~ '^[a-z_]{2,40}$'));
INSERT INTO public.crew_office_tool_slugs (slug) VALUES ('ops_head'), ('people_head'), ('cfo') ON CONFLICT DO NOTHING;
ALTER TABLE public.crew_office_tool_slugs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_office_tool_slugs_owner ON public.crew_office_tool_slugs;
CREATE POLICY crew_office_tool_slugs_owner ON public.crew_office_tool_slugs FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_office_tool_slugs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_office_tool_slugs TO authenticated;
GRANT ALL ON public.crew_office_tool_slugs TO service_role;

CREATE OR REPLACE FUNCTION public.crew_office_agent_allowed(p_agent uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.crew_agents a JOIN public.crew_office_tool_slugs s ON s.slug = a.slug WHERE a.id = p_agent AND a.active)
$$;

-- The owner sets the whole list at once (an empty list turns the tools off for everyone). Only active agents can be on it.
CREATE OR REPLACE FUNCTION public.crew_set_office_agents(p_slugs text[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_slugs text[] := ARRAY(SELECT DISTINCT btrim(x) FROM unnest(coalesce(p_slugs, '{}')) x WHERE btrim(x) <> '');
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can choose who may use Zoho Sheet, Docs and Meeting'; END IF;
  IF cardinality(v_slugs) > 20 THEN RAISE EXCEPTION 'too many agents'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_slugs) x WHERE NOT EXISTS (SELECT 1 FROM public.crew_agents a WHERE a.slug = x AND a.active)) THEN RAISE EXCEPTION 'every agent on the list must be an active agent'; END IF;
  DELETE FROM public.crew_office_tool_slugs WHERE true;
  INSERT INTO public.crew_office_tool_slugs (slug) SELECT unnest(v_slugs);
END $$;
REVOKE ALL ON FUNCTION public.crew_office_agent_allowed(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_office_agent_allowed(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.crew_set_office_agents(text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_set_office_agents(text[]) TO authenticated, service_role;

-- 3. reading: sheets, documents, meetings ---------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_office_connection() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id FROM public.agent_connections c
   WHERE c.kind = 'zoho_office' AND c.config ->> 'dc' IS NOT NULL AND EXISTS (SELECT 1 FROM unnest(c.vault_secret_names) n WHERE n LIKE '%\_refresh')
   ORDER BY (c.status = 'connected') DESC, c.created_at LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.crew_office_read_reserve(p_agent uuid, p_kind text, p_resource text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE a public.crew_agents; v_conn uuid; v_err text; v_id uuid; v_max integer; v_res text := nullif(btrim(coalesce(p_resource, '')), '');
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('sheet', 'doc', 'meeting') THEN RAISE EXCEPTION 'unknown kind of read'; END IF;
  v_max := CASE p_kind WHEN 'meeting' THEN 12 ELSE 20 END;
  v_conn := public.crew_office_connection();
  IF NOT public.crew_office_agent_allowed(p_agent) THEN v_err := 'this tool is for the operations and task team';
  ELSIF a.paused THEN v_err := 'you are paused by the owner: you cannot read';
  ELSIF v_conn IS NULL THEN v_err := 'the owner must connect Zoho Sheet, Docs and Meeting in Agent > Connections';
  ELSIF p_kind IN ('sheet', 'doc') AND (v_res IS NULL OR v_res !~ '^[A-Za-z0-9]{8,64}$') THEN v_err := 'give the WorkDrive file id or the link of the file';
  ELSIF p_kind = 'meeting' AND v_res IS NOT NULL AND v_res !~ '^[0-9]{6,24}$' THEN v_err := 'session_id must be the meeting key (digits)';
  ELSIF (SELECT count(*) FROM public.crew_office_reads r WHERE r.agent_id = p_agent AND r.kind = p_kind AND r.status IN ('reserved', 'ok') AND r.created_at > now() - interval '1 hour') >= v_max THEN
    v_err := format('you may do this %s times an hour: you have used them, wait a while', v_max);
  END IF;
  IF v_err IS NOT NULL THEN
    IF (SELECT count(*) FROM public.crew_office_reads r WHERE r.agent_id = p_agent AND r.status = 'refused' AND r.created_at > now() - interval '1 day') < 30 THEN
      INSERT INTO public.crew_office_reads (agent_id, connection_id, kind, resource, status, error) VALUES (p_agent, v_conn, p_kind, left(v_res, 64), 'refused', left(v_err, 300));
    END IF;
    RETURN jsonb_build_object('allowed', false, 'error', v_err);
  END IF;
  INSERT INTO public.crew_office_reads (agent_id, connection_id, kind, resource, status) VALUES (p_agent, v_conn, p_kind, left(v_res, 64), 'reserved') RETURNING id INTO v_id;
  RETURN jsonb_build_object('allowed', true, 'read_id', v_id, 'connection_id', v_conn, 'kind', p_kind, 'resource', coalesce(v_res, ''));
END $$;

CREATE OR REPLACE FUNCTION public.crew_office_read_finish(p_read uuid, p_count integer, p_ok boolean, p_error text DEFAULT NULL, p_detail text DEFAULT NULL) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE public.crew_office_reads SET status = CASE WHEN p_ok THEN 'ok' ELSE 'failed' END, item_count = greatest(coalesce(p_count, 0), 0),
         error = CASE WHEN p_ok THEN NULL ELSE left(coalesce(p_error, 'failed'), 300) END, detail = coalesce(left(p_detail, 255), detail)
   WHERE id = p_read AND status = 'reserved'
$$;

-- 4. creating a Zoho Writer document: only after the owner approved the proposal ------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crew_check_drive_proposal() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
BEGIN
  IF NEW.payload ->> 'provider' IS NULL OR NEW.payload ->> 'provider' NOT IN ('google_drive', 'zoho_workdrive', 'zoho_writer') THEN RAISE EXCEPTION 'a Drive action needs payload.provider = "google_drive", "zoho_workdrive" or "zoho_writer"'; END IF;
  -- Zoho WorkDrive: text files only, created in a named folder or a new version of a named file; there is no trash or delete there
  IF NEW.payload ->> 'provider' = 'zoho_workdrive' THEN
    IF NEW.action = 'drive.trash' THEN RAISE EXCEPTION 'Zoho WorkDrive files cannot be deleted by agents'; END IF;
    IF NEW.action = 'drive.create' AND coalesce(btrim(NEW.payload ->> 'folder_id'), '') = '' THEN RAISE EXCEPTION 'a Zoho WorkDrive create needs payload.folder_id'; END IF;
  END IF;
  -- Zoho Writer: a new document made from text, nothing else: never changed, trashed or deleted by an agent
  IF NEW.payload ->> 'provider' = 'zoho_writer' THEN
    IF NOT public.crew_office_agent_allowed(NEW.agent_id) THEN RAISE EXCEPTION 'this tool is for the operations and task team'; END IF;
    IF NEW.action <> 'drive.create' THEN RAISE EXCEPTION 'Zoho Writer documents can only be created by agents, never changed, trashed or deleted'; END IF;
    IF char_length(btrim(coalesce(NEW.payload ->> 'title', ''))) > 255 THEN RAISE EXCEPTION 'the document title is too long (255 characters at most)'; END IF;
    IF char_length(coalesce(NEW.payload ->> 'content', '')) > 50000 THEN RAISE EXCEPTION 'the document text is too long (50,000 characters at most)'; END IF;
    IF NEW.payload ->> 'folder_id' IS NOT NULL AND NEW.payload ->> 'folder_id' !~ '^[A-Za-z0-9]{6,100}$' THEN RAISE EXCEPTION 'folder_id must be a WorkDrive folder id'; END IF;
    IF NEW.payload ->> 'format' IS NOT NULL AND NEW.payload ->> 'format' <> 'writer' THEN RAISE EXCEPTION 'format must be "writer"'; END IF;
  END IF;
  IF NEW.action = 'drive.create' AND (coalesce(btrim(NEW.payload ->> 'title'), '') = '' OR jsonb_typeof(NEW.payload -> 'content') IS DISTINCT FROM 'string') THEN
    RAISE EXCEPTION 'drive.create needs payload {provider, title, content, folder_id?}';
  END IF;
  IF NEW.action IN ('drive.update', 'drive.trash') AND coalesce(btrim(NEW.payload ->> 'file_id'), '') = '' THEN
    RAISE EXCEPTION '% needs payload.file_id', NEW.action;
  END IF;
  IF NEW.action = 'drive.update' AND NEW.payload ->> 'title' IS NULL AND NEW.payload ->> 'content' IS NULL THEN
    RAISE EXCEPTION 'drive.update needs a new title or new content';
  END IF;
  IF length(NEW.payload::text) > 200000 THEN RAISE EXCEPTION 'that Drive file is too large for one proposal'; END IF;
  NEW.requires_approver := 'owner';
  NEW.status := 'pending';
  IF NEW.action = 'drive.trash' THEN NEW.risk := 'high'; ELSIF NEW.risk = 'low' THEN NEW.risk := 'medium'; END IF;
  RETURN NEW;
END $f$;

CREATE OR REPLACE FUNCTION public.crew_doc_create_reserve(p_agent uuid, p_proposal uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE p public.crew_proposals; v_conn uuid; v_title text; v_folder text; v_id uuid; v_dup record; a public.crew_agents;
BEGIN
  SELECT * INTO a FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO p FROM public.crew_proposals WHERE id = p_proposal;
  IF NOT FOUND OR p.agent_id <> p_agent OR p.action <> 'drive.create' OR p.payload ->> 'provider' IS DISTINCT FROM 'zoho_writer' OR p.status <> 'approved' OR p.executed_at IS NOT NULL THEN
    RETURN jsonb_build_object('allowed', false, 'error', 'that is not an approved, not yet executed Zoho Writer document of yours');
  END IF;
  IF NOT public.crew_office_agent_allowed(p_agent) THEN RETURN jsonb_build_object('allowed', false, 'error', 'this tool is for the operations and task team'); END IF;
  IF a.paused THEN RETURN jsonb_build_object('allowed', false, 'error', 'you are paused by the owner'); END IF;
  v_conn := public.crew_office_connection();
  IF v_conn IS NULL THEN RETURN jsonb_build_object('allowed', false, 'error', 'the owner must connect Zoho Sheet, Docs and Meeting in Agent > Connections'); END IF;
  v_title := btrim(p.payload ->> 'title');
  v_folder := nullif(btrim(coalesce(p.payload ->> 'folder_id', '')), '');
  -- the same title in the same folder is not made twice: the earlier document is reported instead
  SELECT q.id, q.result INTO v_dup FROM public.crew_proposals q
   WHERE q.id <> p.id AND q.action = 'drive.create' AND q.payload ->> 'provider' = 'zoho_writer' AND q.status = 'executed' AND q.result ->> 'url' IS NOT NULL
     AND lower(btrim(q.payload ->> 'title')) = lower(v_title) AND coalesce(btrim(q.payload ->> 'folder_id'), '') = coalesce(v_folder, '') ORDER BY q.executed_at DESC LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('allowed', false, 'error', 'a document with that title already exists in that folder', 'already', jsonb_build_object('url', v_dup.result ->> 'url', 'doc_id', v_dup.result ->> 'doc_id'));
  END IF;
  -- one claim at a time (a claim older than 10 minutes counts as lost); three failed tries at most
  IF EXISTS (SELECT 1 FROM public.crew_office_reads r WHERE r.kind = 'doc_create' AND r.resource = p.id::text AND (r.status = 'ok' OR (r.status = 'reserved' AND r.created_at > now() - interval '10 minutes'))) THEN
    RETURN jsonb_build_object('allowed', false, 'error', 'this document is already being created');
  END IF;
  IF (SELECT count(*) FROM public.crew_office_reads r WHERE r.kind = 'doc_create' AND r.resource = p.id::text AND r.status = 'failed') >= 3 THEN
    RETURN jsonb_build_object('allowed', false, 'error', 'creating this document failed three times: tell the owner');
  END IF;
  INSERT INTO public.crew_office_reads (agent_id, connection_id, kind, resource, detail, status) VALUES (p_agent, v_conn, 'doc_create', p.id::text, left(v_title, 255), 'reserved') RETURNING id INTO v_id;
  RETURN jsonb_build_object('allowed', true, 'read_id', v_id, 'connection_id', v_conn, 'title', v_title, 'content', coalesce(p.payload ->> 'content', ''), 'folder_id', v_folder, 'proposal_id', p.id);
END $$;

REVOKE ALL ON FUNCTION public.crew_office_connection(), public.crew_office_read_reserve(uuid, text, text), public.crew_office_read_finish(uuid, integer, boolean, text, text), public.crew_doc_create_reserve(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_office_connection(), public.crew_office_read_reserve(uuid, text, text), public.crew_office_read_finish(uuid, integer, boolean, text, text), public.crew_doc_create_reserve(uuid, uuid) TO service_role;

-- 5. what the agents are told (one short note in the 'who-to-ask' company knowledge, once; and the reporting line) ---------------------------------------------------
INSERT INTO public.crew_knowledge (topic, body) VALUES ('who-to-ask', E'ZOHO OFFICE (the operations and task team only: Henry, Margaret and Hale): To read a native Zoho Sheet use op sheet_read with its WorkDrive file id or link (never download it). To read a Zoho Doc use op doc_read; to create one propose drive.create with provider zoho_writer (the owner approves). To know the next meeting or who attended, use op zoho_meetings. Everyone else asks Henry or Margaret.')
ON CONFLICT (topic) DO UPDATE SET body = left(public.crew_knowledge.body || E'\n\n' || E'ZOHO OFFICE (the operations and task team only: Henry, Margaret and Hale): To read a native Zoho Sheet use op sheet_read with its WorkDrive file id or link (never download it). To read a Zoho Doc use op doc_read; to create one propose drive.create with provider zoho_writer (the owner approves). To know the next meeting or who attended, use op zoho_meetings. Everyone else asks Henry or Margaret.', 20000), updated_at = now()
  WHERE public.crew_knowledge.body NOT LIKE '%ZOHO OFFICE%';
-- the reporting line, only where the text does not say it yet
UPDATE public.crew_knowledge SET body = replace(body, '- Margaret, Head of People, Tasks & Product:', '- Margaret, Head of People, Tasks & Product (reports to Henry):'), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%- Margaret, Head of People, Tasks & Product:%';
UPDATE public.crew_knowledge SET body = replace(body, '- Henry, Head of Operations:', '- Henry, Head of Operations (reports to Hale):'), updated_at = now()
 WHERE topic = 'who-to-ask' AND body LIKE '%- Henry, Head of Operations:%';
