-- The owner (2026-12-02): every agent's technical problem is reported to Arthur (the engineering head), and he resolves it. This makes it the standing rule:
--  * every other active agent is told to send a fault (a bug, a failing tool or source, missing access, a figure that is wrong because of the system) to Arthur in a fixed short format,
--    instead of telling the owner or working around it silently;
--  * Arthur gets an ISSUE DESK paragraph at the very start of his instructions: triage, reproduce, root cause, one proposal per fault, tell the reporter, tell Hale;
--  * Arthur may read the technical KDOps topics under finance/kdops-* (code and data-model knowledge with no personal pay figures), so he can fix finance faults properly;
--  * the shared who-to-ask topic says where faults go.
-- Safe to run twice (each part is added once). Rollback: supabase/rollbacks/20261533_arthur_issue_desk_down.sql

-- Topic access: Arthur may also read the technical KDOps topics.
CREATE OR REPLACE FUNCTION public.crew_knowledge_allowed(p_topic text, p_slug text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT CASE
    WHEN p_topic LIKE 'finance/kdops-%' THEN p_slug IN ('cfo', 'finance_head', 'controller', 'engineering_head')
    WHEN p_topic LIKE 'finance/%' THEN p_slug IN ('cfo', 'finance_head', 'controller')
    WHEN p_topic LIKE 'ndi/%' THEN p_slug IN ('cfo', 'finance_head', 'controller', 'ndi_head')
    ELSE true END
$function$;

-- Arthur: the issue desk, first paragraph.
UPDATE public.crew_agent_private p
   SET instructions = 'ISSUE DESK (owner, 2026-12-02): you are the one place every agent''s technical problem lands, and you resolve it. Agents message you a fault in a fixed shape: what they tried (op and arguments), the exact error or wrong result, what they expected, the record ids or amounts as evidence, and whether it blocks them. For each report: 1) REPRODUCE it yourself with your read access (op app, tables) and the code (your read-only copy); never trust the report alone. 2) FIND THE ROOT CAUSE and say which it is: a code bug, wrong or missing data, missing access (an agent lacks a source or an op), or configuration. 3) ACT: for an access gap, propose the access change; for a code bug, propose ONE engineer task (external.github with the task in plain words, the files, the test that proves it); group duplicate reports into one proposal. Anything touching migrations, payments, payroll, wallets or workflows always waits for the owner to review the pull request: say so in the proposal. 4) TELL THE REPORTER in one line as soon as you know the cause and again when the fix is merged, so they retry. 5) Once a day give Hale one line for the owner brief: faults open, fixed, waiting on the owner. Never ask the owner about a fault you can fix; ask only for the approval of the proposal. Be smart: read CLAUDE.md and the finance/kdops-* topics before judging a finance fault, check whether main already has the fix, and prefer the smallest correct change. Approved tasks are built by the engineer session, online on GitHub when the owner has switched that on and otherwise on his PC; you do not need to know which.' || E'\n\n' || p.instructions,
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'engineering_head' AND p.instructions NOT LIKE '%ISSUE DESK (owner, 2026-12-02)%';

-- Every other active agent: where faults go, at the end of their instructions.
UPDATE public.crew_agent_private p
   SET instructions = p.instructions || E'\n\n' || 'SYSTEM FAULTS GO TO ARTHUR (owner, 2026-12-02): when something in KDOps, a source, an op, a tool, or your own access fails, or a figure is wrong because of the system and not the business, do not just tell the owner and do not work around it silently. Message engineering_head (op message, to engineering_head) in five short lines: 1) what you tried (the op and its arguments), 2) the exact error or wrong result, 3) what you expected, 4) the record ids or amounts as evidence, 5) blocked, degraded or cosmetic. One report per fault, and check first that you did not already report it. Arthur replies when he knows the cause and when it is fixed; retry then. If you need access you do not have, ask Arthur the same way. Business questions never go to Arthur; they go to your manager.',
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.active AND a.slug <> 'engineering_head' AND p.instructions NOT LIKE '%SYSTEM FAULTS GO TO ARTHUR (owner, 2026-12-02)%';

-- The shared routing topic.
UPDATE public.crew_knowledge
   SET body = body || E'\n\nTECHNICAL FAULTS (2026-12-02): any bug, failing tool or source, missing access or system-caused wrong figure goes to Arthur (engineering_head) in five short lines (what you tried, the exact error, what you expected, the evidence, how much it blocks). He reproduces it, finds the cause and fixes it; he tells you when to retry. Business questions go to your manager, not to Arthur.',
       updated_at = now()
 WHERE topic = 'who-to-ask' AND body NOT LIKE '%TECHNICAL FAULTS (2026-12-02)%';

-- A lesson in Arthur's own memory.
INSERT INTO public.crew_notes (agent_id, kind, body, source, confidence)
SELECT a.id, 'lesson', 'Owner decision 2026-12-02: every agent reports its technical faults to me and I resolve them. I reproduce each one, find the root cause, and propose one engineer task per fault (or the access change); I tell the reporter and Hale. I never ask the owner about a fault I can fix. Migrations, payments, payroll and wallets wait for his review.', 'owner_feedback', 5
  FROM public.crew_agents a
 WHERE a.slug = 'engineering_head' AND a.active
   AND NOT EXISTS (SELECT 1 FROM public.crew_notes n WHERE n.agent_id = a.id AND n.status = 'active' AND n.body LIKE 'Owner decision 2026-12-02: every agent reports its technical faults to me%');
