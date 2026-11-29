-- Agents who left the team (merged into a colleague) used to vanish: crew_agents is readable only while active, so their old messages showed as
-- "An executive" and answering them failed with "unknown agent" (crew_say refuses inactive agents, and rightly).
--   * crew_agents.successor_id: who took over a retired agent's work, so the app can say "now handled by <name>" and route an answer there.
--   * the company owner can now also READ inactive rows (names and titles resolve). Additive: the existing policy for everyone else is unchanged,
--     nobody gains any write access, and crew_say still refuses inactive agents.
-- Rollback: supabase/rollbacks/20261491_crew_retired_visible_down.sql

ALTER TABLE public.crew_agents ADD COLUMN IF NOT EXISTS successor_id uuid REFERENCES public.crew_agents(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS crew_agents_owner_reads_retired ON public.crew_agents;
CREATE POLICY crew_agents_owner_reads_retired ON public.crew_agents FOR SELECT TO authenticated
  USING (NOT active AND public.crew_is_company_owner());

-- who took over whom (only where both exist, and only where nothing was set yet; marketing_head is active again, so it is not here)
UPDATE public.crew_agents o SET successor_id = s.id
FROM (VALUES ('fpa', 'controller'), ('revenue', 'controller'), ('payroll', 'controller'), ('treasury', 'controller'),
             ('tasks_head', 'people_head'), ('product_head', 'people_head'), ('compliance_head', 'finance_head')) AS m(old_slug, new_slug)
JOIN public.crew_agents s ON s.slug = m.new_slug
WHERE o.slug = m.old_slug AND o.id <> s.id AND NOT o.active AND o.successor_id IS NULL;
