-- Rolls back 20261506000000_kdoffice_charter.sql: the three database gates, the paragraphs, the swapped wording, Hale's title and name, Margaret's line.
-- Idempotent. The charter knowledge topics are removed too.

DROP TRIGGER IF EXISTS crew_agent_change_hale_only ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_agent_change_hale_only();
DROP TRIGGER IF EXISTS crew_mistake_to_hale ON public.crew_mistakes;
DROP FUNCTION IF EXISTS public.crew_mistake_to_hale();
DROP TRIGGER IF EXISTS crew_external_owner_only ON public.crew_proposals;
DROP FUNCTION IF EXISTS public.crew_external_owner_only();

-- the paragraphs (each was one line, appended after a blank line)
UPDATE public.crew_agent_private SET instructions = regexp_replace(instructions, E'\n\nCHARTER \\(all agents[^\n]*', ''), updated_at = now() WHERE position('CHARTER (all agents' IN instructions) > 0;
UPDATE public.crew_agent_private SET instructions = regexp_replace(instructions, E'\n\nCHIEF OF STAFF \\(your title[^\n]*', ''), updated_at = now() WHERE position('CHIEF OF STAFF (your title' IN instructions) > 0;
UPDATE public.crew_agent_private SET instructions = regexp_replace(instructions, E'\n\nENGINEERING CHARTER\\.[^\n]*', ''), updated_at = now() WHERE position('ENGINEERING CHARTER.' IN instructions) > 0;

-- the swapped wording, back as it was
UPDATE public.crew_agent_private p SET instructions = replace(p.instructions, 'Prepared by <your name>, Chief of Staff', 'Prepared by <your name>, Chief Financial Officer'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo';
UPDATE public.crew_agent_private p SET instructions = replace(p.instructions, 'resolve conflicts, convene meetings of the heads', 'resolve conflicts, clear low-risk engineering changes, convene meetings of the heads'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo';
UPDATE public.crew_agent_private p SET instructions = replace(p.instructions, 'ROLE: Chief of Staff (formerly CFO) and manager of every agent', 'ROLE: CFO and manager of every agent'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo';
UPDATE public.crew_agent_private p SET persona = replace(p.persona, 'The Chief of Staff (slug cfo).', 'The CFO.'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo';
UPDATE public.crew_agent_private p SET instructions = replace(p.instructions, 'EVERY change, whatever its risk, waits for the owner''s approval: nobody else can clear one, the Chief of Staff included.', 'A LOW-risk change may be cleared by the CFO (who tells the owner); medium or high needs the owner.'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'engineering_head';
UPDATE public.crew_agent_private p SET instructions = replace(p.instructions, 'Margaret (Head of People, Tasks and Product) reports to you: you roll her status up to Hale, and you own task follow-through across the companies.', 'The Head of Tasks reports to you: you own task follow-through across the companies.'), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'ops_head';
UPDATE public.crew_agent_private SET instructions = replace(instructions, 'Three logged mistakes in 30 days and your manager takes it to Hale, who decides whether it is worth a proposal to let you go and bring in someone else; the owner decides, every time.', 'Three logged mistakes in 30 days and your manager may propose letting you go and bringing in someone else; the owner decides.'), updated_at = now();

-- the hiring and firing sentence of YOUR PEOPLE (Hale's and the Heads' versions), back to the original for the three managers
UPDATE public.crew_agent_private p SET
  instructions = left(p.instructions, position('A Head who brings you a problem with their own report, and anyone with 3 or more mistakes in 30 days' IN p.instructions) - 1)
    || 'If someone has 3 or more mistakes in 30 days, propose letting them go AND a replacement in the same run: {"op":"propose","action":"agent.retire","summary":"...","rationale":"...","payload":{"agent":"<slug>","reason":"..."}}, then (the person must have left first, so the replacement waits for the owner to approve the first) message the owner that you will propose a replacement with a good English name as soon as it is approved: {"op":"propose","action":"agent.hire","summary":"...","payload":{"name":"<First Last>","replaces":"<slug of the person who left>"}}. The database refuses a proposal with fewer than 3 logged mistakes. A replacement takes over the same job and rules, with no history.'
    || substr(p.instructions, position('A replacement takes over the same job and rules, with no history.' IN p.instructions) + length('A replacement takes over the same job and rules, with no history.')),
  updated_at = now()
FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug IN ('cfo', 'finance_head', 'ops_head')
  AND position('A Head who brings you a problem with their own report, and anyone with 3 or more mistakes in 30 days' IN p.instructions) > 0;
UPDATE public.crew_agent_private p SET
  instructions = left(p.instructions, position('If someone who reports to you has 3 or more mistakes in 30 days, or you otherwise have a problem with them' IN p.instructions) - 1)
    || 'If someone has 3 or more mistakes in 30 days, propose letting them go AND a replacement in the same run: {"op":"propose","action":"agent.retire","summary":"...","rationale":"...","payload":{"agent":"<slug>","reason":"..."}}, then (the person must have left first, so the replacement waits for the owner to approve the first) message the owner that you will propose a replacement with a good English name as soon as it is approved: {"op":"propose","action":"agent.hire","summary":"...","payload":{"name":"<First Last>","replaces":"<slug of the person who left>"}}. The database refuses a proposal with fewer than 3 logged mistakes. A replacement takes over the same job and rules, with no history.'
    || substr(p.instructions, position('A replacement takes over the same job and rules, with no history.' IN p.instructions) + length('A replacement takes over the same job and rules, with no history.')),
  updated_at = now()
FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug IN ('finance_head', 'ops_head')
  AND position('If someone who reports to you has 3 or more mistakes in 30 days, or you otherwise have a problem with them' IN p.instructions) > 0;

-- Charles and Henry may propose again
UPDATE public.crew_agent_private p SET allowed_actions = (SELECT array_agg(DISTINCT x) FROM unnest(p.allowed_actions || ARRAY['agent.retire', 'agent.hire']) x), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug IN ('finance_head', 'ops_head');

-- Hale's title and name as they were before (the migrations' own values), Margaret back under Hale
UPDATE public.crew_agents SET title = 'Chief Financial Officer', name = 'Hale King', updated_at = now() WHERE slug = 'cfo';
UPDATE public.crew_agents SET reports_to = (SELECT id FROM public.crew_agents WHERE slug = 'cfo' AND active), updated_at = now() WHERE slug = 'people_head' AND active;

DELETE FROM public.crew_knowledge WHERE topic IN ('charter', 'charter-log');
