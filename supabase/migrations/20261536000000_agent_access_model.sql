-- Owner decision 2026-12-02: every agent can READ everything; each agent can WRITE only what its role needs; nobody approves anything or sends money.
--   * Read: all 58 app sources and every base (test bases excluded) for every active agent.
--   * Delete: only Hale (cfo). Charles, Edmund and Henry lose their delete actions; the rest never had one.
--   * Create and update: Hale and Arthur (all bases), Charles and Edmund (finance bases, as before), Amelia (NDI base, plus app records), Henry, Charlotte and Margaret (tasks).
--   * Tasks (tm_tasks) become writable by every active agent role; Arthur can also write clients, vendors and subscriptions.
--   * Approving or paying is unchanged and stays impossible: no agent has an approve action, no write source has a paid/approved column, payment batches stay drafts.
-- Changes only data (permissions and rules); no function changes. Safe to run twice: the snapshot is taken once.
-- Rollback: supabase/rollbacks/20261536_agent_access_model_down.sql (restores from the snapshot table)

CREATE TABLE IF NOT EXISTS public.crew_access_snapshot_20261536 (
  agent_id uuid PRIMARY KEY, allowed_actions text[], allowed_read_bases uuid[], allowed_write_bases uuid[], allowed_sources text[]
);
ALTER TABLE public.crew_access_snapshot_20261536 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_access_snapshot_20261536 FROM PUBLIC, anon, authenticated;
INSERT INTO public.crew_access_snapshot_20261536 (agent_id, allowed_actions, allowed_read_bases, allowed_write_bases, allowed_sources)
SELECT p.agent_id, p.allowed_actions, p.allowed_read_bases, p.allowed_write_bases, p.allowed_sources FROM public.crew_agent_private p
ON CONFLICT (agent_id) DO NOTHING;
CREATE TABLE IF NOT EXISTS public.crew_access_snapshot_20261536_sources (source text PRIMARY KEY, roles text[]);
ALTER TABLE public.crew_access_snapshot_20261536_sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crew_access_snapshot_20261536_sources FROM PUBLIC, anon, authenticated;
INSERT INTO public.crew_access_snapshot_20261536_sources (source, roles) SELECT source, roles FROM public.crew_app_write_sources ON CONFLICT (source) DO NOTHING;

-- 1. read everything -----------------------------------------------------------------------------------------------------------------------------
UPDATE public.crew_agent_private p
   SET allowed_sources = (SELECT array_agg(s.name ORDER BY s.name) FROM public.crew_app_sources s),
       allowed_read_bases = (SELECT array_agg(b.id ORDER BY b.name) FROM nc_meta.bases b WHERE b.name !~* 'test'),
       updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.active;

-- 2. which bases each agent may write -----------------------------------------------------------------------------------------------------------
-- Hale gets the same finance bases Charles and Edmund have; Arthur gets every real base; Amelia keeps the NDI base.
UPDATE public.crew_agent_private p
   SET allowed_write_bases = (SELECT allowed_write_bases FROM public.crew_agent_private f JOIN public.crew_agents fa ON fa.id = f.agent_id WHERE fa.slug = 'finance_head'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo' AND a.active;
UPDATE public.crew_agent_private p
   SET allowed_write_bases = (SELECT array_agg(b.id ORDER BY b.name) FROM nc_meta.bases b WHERE b.name !~* 'test'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'engineering_head' AND a.active;

-- 3. which actions each agent may propose --------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.acts(p_slug text, p_add text[], p_remove text[]) RETURNS void LANGUAGE sql AS $f$
  UPDATE public.crew_agent_private p
     SET allowed_actions = (SELECT coalesce(array_agg(DISTINCT x ORDER BY x), '{}') FROM unnest(array_cat(p.allowed_actions, p_add)) x WHERE x <> ALL (p_remove)), updated_at = now()
    FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = p_slug AND a.active;
$f$;
SELECT pg_temp.acts('cfo',              ARRAY['record.create', 'record.update', 'record.soft_delete', 'app.soft_delete'], '{}');            -- the only one who deletes
SELECT pg_temp.acts('finance_head',     '{}', ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('controller',       '{}', ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('ops_head',         '{}', ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('engineering_head', ARRAY['record.create', 'record.update', 'app.create', 'app.update'], ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('ndi_head',         ARRAY['app.create', 'app.update'], ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('people_head',      ARRAY['app.create', 'app.update'], ARRAY['record.soft_delete', 'app.soft_delete']);
SELECT pg_temp.acts('marketing_head',   ARRAY['app.create', 'app.update'], ARRAY['record.soft_delete', 'app.soft_delete']);

-- 4. which write sources each role may use ------------------------------------------------------------------------------------------------------
UPDATE public.crew_app_write_sources SET roles = ARRAY['cfo', 'finance_head', 'accountant', 'ops_head', 'engineering_head', 'ndi_head', 'people_head', 'marketing_head'] WHERE source = 'tasks';
UPDATE public.crew_app_write_sources SET roles = (SELECT array_agg(DISTINCT r) FROM unnest(array_cat(roles, ARRAY['engineering_head'])) r) WHERE source IN ('clients', 'vendors', 'subscriptions');
UPDATE public.crew_app_write_sources SET roles = (SELECT array_agg(DISTINCT r) FROM unnest(array_cat(roles, ARRAY['ndi_head'])) r) WHERE source IN ('clients', 'vendors');

-- 5. the rule every agent is told ---------------------------------------------------------------------------------------------------------------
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

SELECT pg_temp.add_para('ACCESS MODEL (owner, 2026-12-02)',
$p$ACCESS MODEL (owner, 2026-12-02): (1) You can READ everything the system holds, whatever your role: the books, HR (leave, attendance, people), tasks, projects, fleet and every base. (2) You may WRITE only what your role needs, always as a proposal: Hale creates, updates and is the ONLY one who may delete (to the trash, 30 days); Charles and Edmund create and update finance records and draft batch payments, invoices and payroll runs, and never delete (ask Hale); Arthur creates and updates across the apps, the bases and the code (GitHub, Supabase, Vercel); Henry creates and updates tasks and works from the HR data; Amelia creates and updates the NDI records and tasks; Charlotte and Margaret create and update tasks. (3) NOBODY may approve or send money: never approve an expense claim, a batch payment, a budget or a payroll run, never mark anything paid or sent, never give a payment instruction. You draft; the owner approves. (4) If you need something outside your role, ask the colleague who owns it in ONE message (finance data and money questions go to Charles, deletes to Hale, code and system faults to Arthur) instead of giving up or doing it another way. (5) When a write is refused, say which rule refused it and who can do it.$p$);
