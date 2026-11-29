-- Rolls back 20261497000000_crew_office.sql: the Zoho Writer provider and the reading functions go; the read log and any Zoho Office connections are removed.
-- (A proposal that already used provider zoho_writer stays in the table as it is.)
DROP FUNCTION IF EXISTS public.crew_doc_create_reserve(uuid, uuid);
DROP FUNCTION IF EXISTS public.crew_set_office_agents(text[]);
DROP FUNCTION IF EXISTS public.crew_office_agent_allowed(uuid);
DROP TABLE IF EXISTS public.crew_office_tool_slugs;
DROP FUNCTION IF EXISTS public.crew_office_read_finish(uuid, integer, boolean, text, text);
DROP FUNCTION IF EXISTS public.crew_office_read_reserve(uuid, text, text);
DROP FUNCTION IF EXISTS public.crew_office_connection();
DROP TABLE IF EXISTS public.crew_office_reads;

CREATE OR REPLACE FUNCTION public.crew_check_drive_proposal() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
BEGIN
  IF NEW.payload ->> 'provider' IS NULL OR NEW.payload ->> 'provider' NOT IN ('google_drive', 'zoho_workdrive') THEN RAISE EXCEPTION 'a Drive action needs payload.provider = "google_drive" or "zoho_workdrive"'; END IF;
  -- Zoho WorkDrive: text files only, created in a named folder or a new version of a named file; there is no trash or delete there
  IF NEW.payload ->> 'provider' = 'zoho_workdrive' THEN
    IF NEW.action = 'drive.trash' THEN RAISE EXCEPTION 'Zoho WorkDrive files cannot be deleted by agents'; END IF;
    IF NEW.action = 'drive.create' AND coalesce(btrim(NEW.payload ->> 'folder_id'), '') = '' THEN RAISE EXCEPTION 'a Zoho WorkDrive create needs payload.folder_id'; END IF;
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

DELETE FROM public.agent_connections WHERE kind = 'zoho_office';
ALTER TABLE public.agent_connections DROP CONSTRAINT IF EXISTS agent_connections_kind_check;
ALTER TABLE public.agent_connections ADD CONSTRAINT agent_connections_kind_check
  CHECK (kind IN ('cliq', 'slack', 'email', 'webhook', 'n8n', 'whatsapp', 'api', 'discord', 'teams', 'gchat', 'telegram'));

UPDATE public.crew_knowledge SET body = btrim(regexp_replace(body, E'\n*ZOHO OFFICE[^\n]*', '', 'g')) WHERE topic = 'who-to-ask' AND body LIKE '%ZOHO OFFICE%';
UPDATE public.crew_knowledge SET body = replace(replace(body, ' (reports to Henry):', ':'), ' (reports to Hale):', ':') WHERE topic = 'who-to-ask';
DELETE FROM public.crew_knowledge WHERE topic = 'who-to-ask' AND btrim(body) = '';
