DROP POLICY IF EXISTS crew_agents_owner_reads_retired ON public.crew_agents;
ALTER TABLE public.crew_agents DROP COLUMN IF EXISTS successor_id;
