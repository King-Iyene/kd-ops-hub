-- Puts every agent's sources, bases and actions, and the write sources' roles, back as they were before 20261536, and removes the ACCESS MODEL paragraph.
UPDATE public.crew_agent_private p
   SET allowed_actions = s.allowed_actions, allowed_read_bases = s.allowed_read_bases, allowed_write_bases = s.allowed_write_bases, allowed_sources = s.allowed_sources, updated_at = now()
  FROM public.crew_access_snapshot_20261536 s WHERE s.agent_id = p.agent_id;
UPDATE public.crew_app_write_sources w SET roles = s.roles FROM public.crew_access_snapshot_20261536_sources s WHERE s.source = w.source;
UPDATE public.crew_agent_private
   SET instructions = regexp_replace(instructions, 'ACCESS MODEL \(owner, 2026-12-02\)[^\n]*\n\n', ''), updated_at = now()
 WHERE instructions LIKE '%ACCESS MODEL (owner, 2026-12-02)%';
DROP TABLE IF EXISTS public.crew_access_snapshot_20261536;
DROP TABLE IF EXISTS public.crew_access_snapshot_20261536_sources;
