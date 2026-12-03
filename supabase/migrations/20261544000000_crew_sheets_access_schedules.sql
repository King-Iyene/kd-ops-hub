-- Crew additions (owner review 2026-12-03): Data Sheets, Access requests, a read-only Schedules panel.
--   * crew_sheets: named tables of numbers an agent computes ONCE and saves, so everyone (and the owner) reads the same figures instead of each agent adding them up again.
--   * crew_access_requests: an agent says what it could not reach and why; the owner answers Granted or Declined. Granting is still done by the owner through the access model (migration 20261536); this only records the ask.
--   * crew_schedules(): the owner reads every scheduled job (pg_cron) and when it last ran. Read only: nothing here can change a schedule.
-- Additive and idempotent. Rollback: supabase/rollbacks/20261544_crew_sheets_access_schedules_down.sql

-- ── Data Sheets ──
CREATE TABLE IF NOT EXISTS public.crew_sheets (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9][a-z0-9_-]{1,59}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
  columns jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(columns) = 'array'),
  rows jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rows) = 'array'),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  updated_by_agent uuid REFERENCES public.crew_agents(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.crew_sheets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_sheets_owner ON public.crew_sheets;
CREATE POLICY crew_sheets_owner ON public.crew_sheets FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_sheets FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_sheets TO authenticated;
GRANT ALL ON public.crew_sheets TO service_role;

CREATE OR REPLACE FUNCTION public.crew_save_sheet(p_agent uuid, p_slug text, p_title text, p_columns jsonb, p_rows jsonb, p_note text DEFAULT '')
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF jsonb_typeof(p_columns) IS DISTINCT FROM 'array' OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'columns and rows must be lists'; END IF;
  IF jsonb_array_length(p_columns) > 30 THEN RAISE EXCEPTION 'at most 30 columns'; END IF;
  IF jsonb_array_length(p_rows) > 500 THEN RAISE EXCEPTION 'at most 500 rows: save a summary, not the raw data'; END IF;
  IF length(p_rows::text) > 200000 THEN RAISE EXCEPTION 'the sheet is too big (200 KB max)'; END IF;
  IF (SELECT count(*) FROM public.crew_sheets) >= 200 AND NOT EXISTS (SELECT 1 FROM public.crew_sheets WHERE slug = p_slug) THEN RAISE EXCEPTION 'too many sheets: update an existing one'; END IF;
  INSERT INTO public.crew_sheets (slug, title, columns, rows, note, updated_by_agent) VALUES (p_slug, p_title, p_columns, p_rows, coalesce(p_note, ''), p_agent)
  ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, columns = EXCLUDED.columns, rows = EXCLUDED.rows, note = EXCLUDED.note, updated_by_agent = EXCLUDED.updated_by_agent, updated_at = now();
  RETURN p_slug;
END $$;

CREATE OR REPLACE FUNCTION public.crew_list_sheets(p_agent uuid)
RETURNS TABLE (slug text, title text, note text, row_count integer, updated_at timestamptz) LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.slug, s.title, s.note, jsonb_array_length(s.rows), s.updated_at FROM public.crew_sheets s
   WHERE EXISTS (SELECT 1 FROM public.crew_agents a WHERE a.id = p_agent AND a.active) ORDER BY s.updated_at DESC LIMIT 200
$$;

CREATE OR REPLACE FUNCTION public.crew_get_sheet(p_agent uuid, p_slug text)
RETURNS TABLE (slug text, title text, columns jsonb, rows jsonb, note text, updated_at timestamptz) LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.slug, s.title, s.columns, s.rows, s.note, s.updated_at FROM public.crew_sheets s
   WHERE s.slug = p_slug AND EXISTS (SELECT 1 FROM public.crew_agents a WHERE a.id = p_agent AND a.active)
$$;
REVOKE ALL ON FUNCTION public.crew_save_sheet(uuid, text, text, jsonb, jsonb, text), public.crew_list_sheets(uuid), public.crew_get_sheet(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_save_sheet(uuid, text, text, jsonb, jsonb, text), public.crew_list_sheets(uuid), public.crew_get_sheet(uuid, text) TO service_role;

-- ── Access requests ──
CREATE TABLE IF NOT EXISTS public.crew_access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.crew_agents(id) ON DELETE CASCADE,
  what text NOT NULL CHECK (char_length(what) BETWEEN 3 AND 300),
  why text NOT NULL DEFAULT '' CHECK (char_length(why) <= 1000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'granted', 'declined')),
  decision_note text CHECK (decision_note IS NULL OR char_length(decision_note) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE INDEX IF NOT EXISTS crew_access_requests_open_idx ON public.crew_access_requests (created_at DESC) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS crew_access_requests_what_idx ON public.crew_access_requests (lower(what));
ALTER TABLE public.crew_access_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS crew_access_requests_owner ON public.crew_access_requests;
CREATE POLICY crew_access_requests_owner ON public.crew_access_requests FOR SELECT TO authenticated USING (public.crew_is_owner());
REVOKE ALL ON public.crew_access_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crew_access_requests TO authenticated;
GRANT ALL ON public.crew_access_requests TO service_role;

CREATE OR REPLACE FUNCTION public.crew_request_access(p_agent uuid, p_what text, p_why text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crew_agents WHERE id = p_agent AND active) THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  IF p_what IS NULL OR char_length(btrim(p_what)) < 3 THEN RAISE EXCEPTION 'say what you could not reach'; END IF;
  SELECT id INTO v_id FROM public.crew_access_requests WHERE agent_id = p_agent AND status = 'open' AND lower(what) = lower(btrim(p_what)) LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;   -- the same open ask is not repeated
  IF (SELECT count(*) FROM public.crew_access_requests WHERE agent_id = p_agent AND status = 'open') >= 10 THEN RAISE EXCEPTION 'you already have 10 open access requests: wait for the owner'; END IF;
  INSERT INTO public.crew_access_requests (agent_id, what, why) VALUES (p_agent, left(btrim(p_what), 300), left(coalesce(p_why, ''), 1000)) RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.crew_request_access(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_request_access(uuid, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.crew_decide_access_request(p_id uuid, p_status text, p_note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can answer an access request'; END IF;
  IF p_status NOT IN ('granted', 'declined') THEN RAISE EXCEPTION 'bad status'; END IF;
  UPDATE public.crew_access_requests SET status = p_status, decision_note = left(p_note, 500), decided_at = now() WHERE id = p_id AND status = 'open';
END $$;
REVOKE ALL ON FUNCTION public.crew_decide_access_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_decide_access_request(uuid, text, text) TO authenticated, service_role;

-- ── Schedules (read only) ──
CREATE OR REPLACE FUNCTION public.crew_schedules()
RETURNS TABLE (jobname text, schedule text, active boolean, last_run timestamptz, last_status text, last_message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can read the schedules'; END IF;
  RETURN QUERY EXECUTE $q$
    SELECT j.jobname::text, j.schedule::text, j.active,
           (SELECT max(d.start_time) FROM cron.job_run_details d WHERE d.jobid = j.jobid),
           (SELECT d.status::text FROM cron.job_run_details d WHERE d.jobid = j.jobid ORDER BY d.start_time DESC NULLS LAST LIMIT 1),
           (SELECT left(d.return_message, 200) FROM cron.job_run_details d WHERE d.jobid = j.jobid ORDER BY d.start_time DESC NULLS LAST LIMIT 1)
      FROM cron.job j ORDER BY j.jobname $q$;
EXCEPTION WHEN undefined_table OR invalid_schema_name OR insufficient_privilege THEN
  RETURN;   -- no scheduler on this database: an empty list, not an error
END $$;
REVOKE ALL ON FUNCTION public.crew_schedules() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_schedules() TO authenticated;

-- ── Tell the agents ──
CREATE OR REPLACE FUNCTION pg_temp.add_para(p_marker text, p_para text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || p_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE p_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND p.instructions NOT LIKE '%' || p_marker || '%';
END $f$;
SELECT pg_temp.add_para('DATA SHEETS (owner, 2026-12-03)',
$p$DATA SHEETS (owner, 2026-12-03): a figure the team reads more than once (a total, a month-end balance, a headcount by department) is worked out once, by the person who owns it, and saved as a sheet: {"op":"sheet_save","slug":"payroll-by-month","title":"Payroll by month","columns":["Month","Gross","Net"],"rows":[["2026-11",1000,900]],"note":"source and as-of date"}. Read the list with {"op":"sheets"} and one sheet with {"op":"sheet_get","slug":"..."} BEFORE adding numbers up yourself; if a sheet exists and is current, quote it, do not recompute it. Always put the source and the as-of date in the note. Never save a guess as a figure.$p$);
SELECT pg_temp.add_para('ACCESS REQUESTS (owner, 2026-12-03)',
$p$ACCESS REQUESTS (owner, 2026-12-03): if you could not do your job because a table, base, file or tool was out of reach, do not just say so in a message: ask for it once with {"op":"request_access","what":"the exact table or tool","why":"the task it blocks"}. It shows on the owner's screen as a card he can grant or decline. You still cannot change your own access.$p$);
SELECT pg_temp.add_para('OUTSIDE CHANGES (owner, 2026-12-03)',
$p$OUTSIDE CHANGES (owner, 2026-12-03): records can change without you: the owner edits them, a colleague's write is applied at once, a person uses the app. Read a record again just before you write to it or quote it, and never rely on what you saw in an earlier run.$p$);
