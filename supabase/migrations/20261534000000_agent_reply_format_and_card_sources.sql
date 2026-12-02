-- Owner feedback 2026-12-02, three things the agents got wrong:
--   1. Their messages arrive as pasted text with no structure: no table for figures, no sections, no numbers. They must arrange what they send.
--   2. An expense card named a bank that was wrong (it labelled the RECIPIENT account as the bank) and put the bank into the Notes field, which is shown in the table as the description.
--      Every money card must name where the money came from and where it was seen, and Notes must hold only what the owner said the money was for.
--   3. A payment was made and nobody raised a card for it until he pointed at it. Edmund now runs a ledger watch twice a day and raises the cards himself.
-- Also: a colleague's message used to wait up to 15 minutes when the 10-minute wake cooldown refused the wake (seen in the Hale CFO-pack test); the unread sweep now steps in after 4 minutes.
-- Safe to run twice (each paragraph is added once). Rollback: supabase/rollbacks/20261534_agent_reply_format_and_card_sources_down.sql

-- A paragraph goes right after the single-voice rule when an agent starts with it (that rule must stay the first thing Edmund reads), otherwise at the very start.
CREATE OR REPLACE FUNCTION pg_temp.add_para(p_slugs text[], p_marker text, p_para text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  UPDATE public.crew_agent_private p
     SET instructions = CASE
           WHEN p.instructions LIKE 'SINGLE VOICE RULE%' AND strpos(p.instructions, E'\n\n') > 0
             THEN substr(p.instructions, 1, strpos(p.instructions, E'\n\n') - 1) || E'\n\n' || p_para || E'\n\n' || substr(p.instructions, strpos(p.instructions, E'\n\n') + 2)
           ELSE p_para || E'\n\n' || p.instructions END,
         updated_at = now()
    FROM public.crew_agents a
   WHERE a.id = p.agent_id AND a.active AND (p_slugs IS NULL OR a.slug = ANY (p_slugs)) AND p.instructions NOT LIKE '%' || p_marker || '%';
END $f$;

-- 1. How to write to the owner: every active agent.
SELECT pg_temp.add_para(NULL, 'HOW TO WRITE TO THE OWNER (owner, 2026-12-02)',
$p$HOW TO WRITE TO THE OWNER (owner, 2026-12-02): he reads on a screen and wants every answer ARRANGED, never one pasted block of text. Every message to him: line 1 is the answer or the ask in one plain sentence. Then the detail in blocks he can scan: a bold heading line such as **Figures** or **Sources**; a table whenever there are 3 or more numbers or items (a header row, then a rule row |---|---|, then one row per item, at most 6 columns, one fact per cell); "- " bullets for short lists; "1)" "2)" "3)" for steps and decisions; the sources and the as-of date on the last line. Amounts are always written NGN 1,234,567 or USD 1,234.56, never a bare number; dates as 2 Dec 2026. Debts, obligations, balances and payments are always a table: Item | Amount | Due | Status | Source. Questions for him go last under **Needs your decision**, numbered, each answerable with yes, no or one word. No greeting paragraphs, no filler, no repeating what he already knows. Short is good; unarranged is not.$p$);

-- 2. Every money card names its source: the finance function.
SELECT pg_temp.add_para(ARRAY['cfo', 'finance_head', 'controller'], 'EVERY MONEY CARD NAMES ITS SOURCE (owner, 2026-12-02',
$p$EVERY MONEY CARD NAMES ITS SOURCE (owner, 2026-12-02, after he corrected two cards): any proposal or question to the owner about a payment, expense, income or transfer states, as the FIRST line of the rationale and again in the card summary: Paid from (the account the money LEFT: KDOps Paystack balance, Access, FCMB, Moniepoint, Raenest, Payoneer, OPay), Paid to (the recipient), Seen in (where you saw it: KDOps Paystack record, the bank's debit alert email, a bank statement, the KDS Finances table). The RECIPIENT account is not the bank the money came from: never label a recipient account such as Access 8298 as the bank. A KDOps Quick Pay or payout is Paid from: KDOps Paystack balance until a bank debit alert or statement shows which bank funded it. Before you ask the owner, search the mail for that bank's debit alert (amount and date) and cite it. If you cannot find it, write Paid from: not known, say what you searched, and ask; never guess a bank. The Notes field of an expense row holds ONLY what the owner said the money was for, in his own words (for example Reimbursement for dog bite medication): no bank name, no account number, no source text, because Notes show in the table as the description. The bank and the source go in the card, never in Notes.$p$);

-- 3. Ledger watch: Edmund does it, Charles knows the rule.
SELECT pg_temp.add_para(ARRAY['controller', 'finance_head'], 'LEDGER WATCH (owner, 2026-12-02)',
$p$LEDGER WATCH (owner, 2026-12-02): do not wait for the owner to point at a payment he made. Edmund runs a ledger watch twice a day (08:00 and 18:00 Lagos) and whenever he is woken. Look for money that moved with no record: (1) payment_items that succeeded (Quick Pay and any payout that is not already in a payroll run or partner payout) with no matching expense row (same amount and date) and no card waiting; (2) bank debit and credit alert emails in the mail (Access, FCMB, Moniepoint, Raenest, Payoneer, OPay) with no matching row or card; (3) card payments and subscriptions charged. For each one raise ONE card (record.create on the Expenses table, Paid/Done ticked only when the money has left, Notes empty unless the owner already said what it was for) that names Paid from, Paid to and Seen in as above, with your suggested Category in the card text. Then Edmund sends Charles ONE message: a table Date | Amount | Paid to | Paid from | Card. If nothing is missing, log it and send nothing. Charles forwards to the owner only what needs the owner's decision, arranged as the owner asked.$p$);

-- A lesson in the two agents' own memory.
INSERT INTO public.crew_notes (agent_id, kind, body, source, confidence)
SELECT a.id, 'lesson', v.body, 'owner_feedback', 5
  FROM public.crew_agents a
  JOIN (VALUES
    ('controller', 'Owner correction 2026-12-02: every money card names Paid from, Paid to and Seen in; the recipient account is never the bank; Notes hold only what the owner said the money was for; I run the ledger watch and raise cards for payments nobody has recorded, I do not wait to be told.'),
    ('finance_head', 'Owner correction 2026-12-02: every money card names Paid from, Paid to and Seen in; the recipient account is never the bank; Notes hold only what the owner said the money was for; Edmund runs the ledger watch and I forward only what needs the owner, arranged as tables and numbered decisions.')
  ) AS v(slug, body) ON v.slug = a.slug
 WHERE a.active AND NOT EXISTS (SELECT 1 FROM public.crew_notes n WHERE n.agent_id = a.id AND n.status = 'active' AND n.body = v.body);

-- The ledger watch itself: a wake for Edmund at 07:00 and 17:00 UTC (08:00 and 18:00 in Lagos).
CREATE OR REPLACE FUNCTION public.crew_ledger_watch() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_id uuid;
BEGIN
  SELECT a.id INTO v_id FROM public.crew_agents a WHERE a.slug = 'controller' AND a.active AND NOT a.paused;
  IF v_id IS NULL THEN RETURN; END IF;
  PERFORM public.crew_enqueue_wake(v_id,
    'Ledger watch (twice daily): look for money that moved with no record. Check KDOps payment_items that succeeded with no expense row yet, then the mail for bank debit and credit alerts and card payments from the last 3 days. Raise one card per unrecorded payment naming Paid from, Paid to and Seen in. Then send Charles one short table of what you raised, or nothing if every payment is recorded.',
    'owner', NULL, 0);
EXCEPTION WHEN OTHERS THEN NULL;   -- never break the cron job
END $f$;
REVOKE ALL ON FUNCTION public.crew_ledger_watch() FROM PUBLIC, anon, authenticated;

DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-ledger-watch';
    PERFORM cron.schedule('crew-ledger-watch', '0 7,17 * * *', 'select public.crew_ledger_watch()');
  END IF;
END $c$;

-- A refused wake no longer leaves a colleague's message waiting for up to 15 minutes: the sweep now steps in after 4 minutes (it was 10).
CREATE OR REPLACE FUNCTION public.crew_rewake_unread() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN
    SELECT a.id FROM public.crew_agents a
     WHERE a.active AND NOT a.paused
       AND EXISTS (SELECT 1 FROM public.crew_messages m WHERE m.to_agent = a.id AND m.read_at IS NULL AND m.meeting_id IS NULL AND m.created_at < now() - interval '4 minutes' AND m.created_at > now() - interval '3 days')
       AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue w WHERE w.agent_id = a.id AND w.status = 'pending')
       AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue w WHERE w.agent_id = a.id AND w.created_at > now() - interval '4 minutes')
  LOOP
    BEGIN
      PERFORM public.crew_enqueue_wake(r.id, 'Unread messages are waiting for you: read your inbox and answer.', 'owner', NULL, 1);
      n := n + 1;
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
  END LOOP;
  RETURN n;
END $f$;
REVOKE ALL ON FUNCTION public.crew_rewake_unread() FROM PUBLIC, anon, authenticated;
DO $c$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'crew-rewake-unread';
    PERFORM cron.schedule('crew-rewake-unread', '*/2 * * * *', 'select public.crew_rewake_unread()');
  END IF;
END $c$;
