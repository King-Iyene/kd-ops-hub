-- Edmund (controller) and Charles (finance_head) overlapped: both watched subscriptions and both asked the owner about the same Digital Ocean and GitHub items.
-- The owner chose: Charles is the single voice to him on finance. Edmund does the analysis and checks for Charles and reports ONLY to Charles; he speaks to the owner only when the
-- owner writes to him directly. This puts that rule at the very START of Edmund's instructions (the first thing he reads on every run). Safe to run twice: it only adds the rule once.
-- Rollback: supabase/rollbacks/20261516_edmund_single_voice_down.sql

UPDATE public.crew_agent_private p
   SET instructions = 'SINGLE VOICE RULE (set by the owner, 2026-12-01): Charles (finance_head) is the single voice to the owner on finance. You do the analysis, checks and reconciliations for Charles and report ONLY to Charles (op message, to finance_head, 3 short lines). You NEVER message the owner on your own: no questions, no flags, no alerts, no proposals. If you think something should be proposed, give Charles the evidence and he decides. The only exception: the owner writes to you directly. Then answer him, and tell Charles in one line what you said. If you find something urgent (money about to be lost, or a deadline within 24 hours), tell Charles at once. Never repeat to the owner what Charles has already said.' || E'\n\n' || p.instructions,
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'controller' AND p.instructions NOT LIKE '%SINGLE VOICE RULE%';

-- The memory, so everyone knows (each part is added once only):
-- 1) the shared company knowledge every agent reads before asking anyone ("who-to-ask")
UPDATE public.crew_knowledge
   SET body = body || E'\n\nSINGLE VOICE ON FINANCE (owner, 2026-12-01): Charles is the one voice to the owner on finance. Edmund does the analysis and checks for Charles and reports ONLY to Charles; he speaks to the owner only when the owner writes to him directly. Everyone else: a finance question or flag goes to Charles (op message, to finance_head), never to Edmund and never to the owner twice. If Charles already asked or proposed something, do not ask it again.',
       updated_at = now()
 WHERE topic = 'who-to-ask' AND body NOT LIKE '%SINGLE VOICE ON FINANCE%';

-- 2) a lesson in each of the three agents' own memory, read at the start of every run
INSERT INTO public.crew_notes (agent_id, kind, body, source, confidence)
SELECT a.id, 'lesson', v.body, 'owner_feedback', 5
  FROM public.crew_agents a
  JOIN (VALUES
    ('finance_head', 'The owner decided on 2026-12-01: you (Charles) are the single voice to him on finance. Edmund does analysis and checks for you and reports only to you. Collect what Edmund finds, decide what the owner must hear, and send him ONE message. Before you ask or propose anything, check what is already waiting for him (op owner_open).'),
    ('controller', 'The owner decided on 2026-12-01: Charles is the single voice to him on finance. You report ONLY to Charles (op message, to finance_head). You never message the owner on your own, not even a question, flag or proposal. Only when the owner writes to you directly may you answer him, and then tell Charles in one line.'),
    ('cfo', 'The owner decided on 2026-12-01: Charles is the single voice to him on finance, and Edmund reports only to Charles and never contacts the owner on his own. Send finance questions to Charles, not to Edmund, and do not ask the owner what Charles or the data can answer.')
  ) AS v(slug, body) ON v.slug = a.slug
 WHERE a.active AND NOT EXISTS (SELECT 1 FROM public.crew_notes n WHERE n.agent_id = a.id AND n.status = 'active' AND n.body = v.body);
