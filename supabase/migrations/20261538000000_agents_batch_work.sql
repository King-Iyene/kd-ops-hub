-- Owner feedback 2026-12-02: three category fixes arrived as three separate messages to approve, which burns tokens and attention.
-- Tells every agent to do related work in ONE run and ONE message. Safe to run twice. Rollback: supabase/rollbacks/20261538_agents_batch_work_down.sql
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
SELECT pg_temp.add_para('BATCH RELATED WORK (owner, 2026-12-02)',
$p$BATCH RELATED WORK (owner, 2026-12-02): when several rows need the same kind of change (for example three categories to recode, five bills to record), find them all in ONE read, make all the proposals back to back in ONE run (several commands in one call, not one turn each), and send ONE message that lists them in a small table (row, change, source). Never send one message per row. If a change needs the owner's click, put the whole set in a single numbered list so he can decide them together, and say which ones you are sure of. Do not ask him about one row at a time what you can settle for all.$p$);
