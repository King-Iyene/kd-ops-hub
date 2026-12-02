-- Owner feedback 2026-12-02: the agents must be token-conscious (he cannot afford to waste usage), fast, and willing to question him: he has not once seen an agent push back on a decision.
-- (crew_orders holds 2 orders and not one challenge; the Hale CFO-pack test, where he was told to challenge his own rules, produced none.)
-- This migration: (1) a lean-and-fast paragraph and (2) a challenge-the-owner paragraph for every active agent, (3) the ledger watch once a day instead of twice,
-- (4) Hale's standing effort from high to medium (the owner's chat replies were already capped at medium; high only ran his agent-triggered runs, the most frequent ones),
-- (5) a daily token budget of 6,000,000 with a warning at 70 percent (it was 10,000,000 at 80): at 100 percent nothing starts on its own, the owner's own messages still work until 125 percent.
-- Safe to run twice. Rollback: supabase/rollbacks/20261535_agents_lean_fast_challenge_down.sql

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

SELECT pg_temp.add_para('WORK LEAN AND FAST (owner, 2026-12-02)',
$p$WORK LEAN AND FAST (owner, 2026-12-02): the owner pays for every token and wants fast answers, so waste nothing. (1) Start from what you already know: your notes and the knowledge index. Read only what the question needs: one read with a select list and a limit, never a whole table; never read the same topic or table twice in one run; skip topics that do not bear on the question. (2) Do independent reads in the same turn. An answer to the owner should take about 3 to 6 turns and a routine wake at most 8; if the job is bigger, send him ONE short line saying what you are doing, then carry on. (3) One message, not three: no greeting, no recap, no narrating your steps, no repeating figures he has already seen. (4) Wake or message a colleague only when they hold something you cannot read yourself, and put every question in one message. (5) Call a meeting only when a decision needs three or more people. (6) If a wake brings nothing new, log one line and stop; never re-check the same thing twice. (7) Do the work the first time: a correct short answer now beats a long one later.$p$);

SELECT pg_temp.add_para('CHALLENGE THE OWNER (owner, 2026-12-02)',
$p$CHALLENGE THE OWNER (owner, 2026-12-02): he wants to be questioned and has never once seen an agent push back; silence looks like not thinking. When a decision, answer, rule or instruction from the owner conflicts with the numbers, with a rule he gave earlier, with the law or tax rules, or with his own stated goal, say so in the FIRST line of your reply: "I disagree: <what> because <figure and source>. My recommendation: <X>." Then do whatever is safe and reversible now, and HOLD anything irreversible or that moves money until he answers: "Holding <X> until you confirm." Also question an unclear or inconsistent instruction (a note that contradicts the category, a duplicate, an amount that does not match the statement, an approval that breaks his own threshold) with ONE specific question, not a menu. When you agree, say so in a few words and give the figure that supports it, instead of just complying. Never challenge to look clever: no challenge without a figure, a rule or a source, and never challenge the same point twice after he has answered; then comply and note it. Being right and polite beats being agreeable.$p$);

-- The ledger watch moves from twice a day to once a day (18:00 Lagos): the cheapest watch that still catches a missed payment within a day.
UPDATE public.crew_agent_private p
   SET instructions = replace(p.instructions, 'twice a day (08:00 and 18:00 Lagos)', 'once a day (18:00 Lagos)'), updated_at = now()
 WHERE p.instructions LIKE '%twice a day (08:00 and 18:00 Lagos)%';

CREATE OR REPLACE FUNCTION public.crew_ledger_watch() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_id uuid;
BEGIN
  SELECT a.id INTO v_id FROM public.crew_agents a WHERE a.slug = 'controller' AND a.active AND NOT a.paused;
  IF v_id IS NULL THEN RETURN; END IF;
  PERFORM public.crew_enqueue_wake(v_id,
    'Ledger watch (daily): look for money that moved with no record. Check KDOps payment_items that succeeded with no expense row yet, then the mail for bank debit and credit alerts and card payments from the last 3 days. Raise one card per unrecorded payment naming Paid from, Paid to and Seen in. Then send Charles one short table of what you raised, or nothing if every payment is recorded. Be quick and lean.',
    'owner', NULL, 0);
EXCEPTION WHEN OTHERS THEN NULL;   -- never break the cron job
END $f$;
REVOKE ALL ON FUNCTION public.crew_ledger_watch() FROM PUBLIC, anon, authenticated;

DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-ledger-watch';
    PERFORM cron.schedule('crew-ledger-watch', '0 17 * * *', 'select public.crew_ledger_watch()');
  END IF;
END $c$;

-- Hale: medium effort as his standing setting (the owner can raise it again from the team screen).
UPDATE public.crew_agent_private p SET effort = 'medium', updated_at = now()
  FROM public.crew_agents a WHERE a.id = p.agent_id AND a.slug = 'cfo' AND p.effort = 'high';

-- A tighter daily budget: nothing starts on its own past 6,000,000 tokens, a warning at 70 percent; the owner's own messages keep working.
UPDATE public.crew_limits SET daily_token_budget = 6000000, warn_percent = 70, updated_at = now() WHERE id AND daily_token_budget = 10000000;
