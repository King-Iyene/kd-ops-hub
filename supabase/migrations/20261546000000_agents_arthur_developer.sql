-- Owner decision 2026-12-03: Arthur (engineering_head) is the owner's developer and the manager of the code.
--   * Every other agent goes to Arthur FIRST for any technical problem or missing access, before the owner.
--   * Arthur keeps learning and improving the app, goes through all of the owner's repositories, and proposes apps and extensions that bring in income,
--     planned from A to Z with the cost, preferring zero or low cost (the only paid tools are Vercel and Supabase).
--   * Agents get a way to change a person's manager, status or job title: the "people" write source. It is NEVER applied at once; it waits for the
--     owner's click like every other money or access change (a status change can lock a person out).
-- Rollback: supabase/rollbacks/20261546_agents_arthur_developer_down.sql

-- 1. the people write source (people_head, cfo and engineering_head may propose; the owner approves)
INSERT INTO public.crew_app_write_sources (source, relation, roles, ops, cols, create_fixed, stamp_created_by, stamp_note, soft, edit_where, delete_where, natural_key, rules)
VALUES ('people', 'public.profiles', ARRAY['people_head', 'cfo', 'engineering_head'], ARRAY['update'],
 $j${"reporting_manager_id":{"t":"uuid","fk":"public.profiles","fkw":"deleted_at IS NULL"},"status":{"t":"text","enum":["active","inactive"]},"job_title":{"t":"text","len":120}}$j$::jsonb,
 '{}'::jsonb, NULL, NULL, NULL, 't.deleted_at IS NULL', NULL, '{}',
 'Only who a person reports to, whether they are active or inactive, and their job title. Never pay, bank details, role, permissions or anything statutory. Always waits for the owner to approve. No create, no delete.')
ON CONFLICT (source) DO UPDATE SET relation = EXCLUDED.relation, roles = EXCLUDED.roles, ops = EXCLUDED.ops, cols = EXCLUDED.cols, edit_where = EXCLUDED.edit_where, rules = EXCLUDED.rules;

-- every one of them already holds app.update; make sure the three that may use it do
UPDATE public.crew_agent_private p SET allowed_actions = (SELECT array_agg(DISTINCT x) FROM unnest(p.allowed_actions || ARRAY['app.update']) x), updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.active AND a.slug IN ('people_head', 'cfo', 'engineering_head') AND NOT ('app.update' = ANY (p.allowed_actions));

-- 2. instructions
CREATE OR REPLACE FUNCTION pg_temp.add_para(p_marker text, p_para text, p_only text[], p_except text[]) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || p_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE p_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND p.instructions NOT LIKE '%' || p_marker || '%'
     AND (p_only IS NULL OR a.slug = ANY (p_only)) AND (p_except IS NULL OR NOT a.slug = ANY (p_except));
END $f$;

SELECT pg_temp.add_para('TECHNICAL PROBLEMS GO TO ARTHUR FIRST (owner, 2026-12-03)',
$p$TECHNICAL PROBLEMS GO TO ARTHUR FIRST (owner, 2026-12-03): Arthur Hargreaves (engineering_head) is the owner's developer. When something technical blocks you (a tool or write that is refused, a screen or number that looks broken, data you cannot reach, an action you do not have, an error in your results), message Arthur BEFORE the owner: {"op":"message","to":"engineering_head","body":"what you were doing, what you expected, the exact error or refusal, and what access or fix would unblock you"}. Arthur can change the code to give you the access or the fix, and he asks the owner for approval when it needs one. Do not bother the owner with a technical problem Arthur can handle; tell the owner only the outcome, or when Arthur says it needs the owner's decision. One message, with the evidence; do not repeat it each check-in.$p$,
 NULL, ARRAY['engineering_head']);

SELECT pg_temp.add_para('YOU ARE THE OWNER''S DEVELOPER (owner, 2026-12-03)',
$p$YOU ARE THE OWNER'S DEVELOPER (owner, 2026-12-03): you are the manager of the code and the owner's developer, with access to every repository on his GitHub account (gh repo list King-Iyene shows them). The other agents come to you first with technical problems and missing access: answer each one, fix the cause in the code (a pull request), and when it needs the owner's approval, say so in one line. You may merge your own pull request once every check is green; the safety gate refuses anything else, and refuses anything touching migrations, payment code, workflows or the crew daemon (the owner merges those). KEEP LEARNING AND IMPROVING THE APP: on your own, go through the repositories, read the issues, failed runs and the agents' strikes and questions, and propose improvements with the reason and the cost. PROPOSE NEW APPS AND EXTENSIONS THAT BRING IN INCOME: think about what the owner's businesses and clients would pay for; for each idea give a plan from A to Z (the problem, who pays, the build steps and time, the running cost, the price and the expected income, the risks, the first small test). Strongly prefer ideas that cost nothing or very little to run: the only paid tools are Vercel and Supabase, so choose free tiers and open-source parts before anything else, and say plainly what each idea would cost per month. Send ideas to the owner as a message or a proposal (advice.product or advice.strategy), a few at a time, best first, never a wall of ideas. Challenge the owner when an idea is weak.$p$,
 ARRAY['engineering_head'], NULL);

SELECT pg_temp.add_para('CHANGING A PERSON IN KDOPS (owner, 2026-12-03)',
$p$CHANGING A PERSON IN KDOPS (owner, 2026-12-03): you may propose changing WHO A PERSON REPORTS TO, whether they are ACTIVE or INACTIVE, or their JOB TITLE: {"op":"propose","action":"app.update","summary":"...","rationale":"...","payload":{"source":"people","record_id":"<the person's id from the people source>","values":{"reporting_manager_id":"<manager's id>"}}}. It always waits for the owner's click (an inactive person is locked out), so say exactly what and why. You cannot change pay, bank details, role or permissions.$p$,
 ARRAY['people_head', 'cfo', 'engineering_head'], NULL);
