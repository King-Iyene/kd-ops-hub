-- Rollback of 20261550: switch the five new agents off (never deleted), remove the knowledge topics, and take the shared paragraphs back out.
UPDATE public.crew_agents SET active = false, status = 'offline', updated_at = now()
 WHERE name IN ('Eleanor Whitfield', 'Julian Mercer', 'Daniel Okoro', 'Naomi Calloway', 'Imogen Frost');
DELETE FROM public.crew_knowledge WHERE topic IN ('team-directory', 'email-rules', 'finance-sources', 'agent-playbook', 'data-snapshots');
UPDATE public.crew_agent_private p SET instructions = regexp_replace(p.instructions, E'\n\nHUMAN AND PROACTIVE \(all agents.*$', '', 's'), updated_at = now()
 WHERE position('HUMAN AND PROACTIVE (all agents' IN p.instructions) > 0;
UPDATE public.crew_agent_private p SET instructions = regexp_replace(p.instructions, E'\n\nFINANCE PLAYBOOK \(finance team.*?(?=\n\nHUMAN AND PROACTIVE|$)', '', 's'), updated_at = now()
 WHERE position('FINANCE PLAYBOOK (finance team' IN p.instructions) > 0;
