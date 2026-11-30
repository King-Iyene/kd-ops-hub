-- KDOffice charter, part 2: what part 1 (20261506) only wrote as instructions is now enforced or scheduled by the database.
--   1. Hale's Situational Review is checked in the OUTPUT: a daily briefing or weekly report from Hale must say something about every one of his active
--      direct reports (Charles, Charlotte, Amelia, Henry, Arthur: even "no report, status unknown"), or the database refuses it and tells him to do the review first.
--   2. Parallel fan-out: Hale may have at most 3 colleagues woken by him at once (pending or started in the last 20 minutes).
--   3. The cadence: the weekly report (Hale, Fridays to Mondays, Lagos, once per 6 days), Arthur's weekly improvement review, and the charter's live case
--      (a one-time SubSync audit for Arthur and SubSync distribution for Hale) are woken by crew_charter_scan, on the same rules as the other event wakes
--      (only while event watching is on and, if the owner chose that, only while he is online; the same daily caps).
--   4. "The CFO" in the live prompts, personas and company knowledge now names Hale (Chief of Staff). History (messages, notes, proposals, runs) is NOT rewritten:
--      it is the audit trail. The charter topics and the quoted "the CFO" inside the charter paragraph are left alone.
-- Not touched: model tier and thinking effort.
-- Rollback: supabase/rollbacks/20261507_kdoffice_charter_enforce_down.sql  (the wording rewrite is not reversed: it is recorded in "charter-log")

-- ── 1. THE BRIEFING MUST COVER THE WHOLE TEAM ───────────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.crew_brief_needs_review() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_hale uuid; v_missing text;
BEGIN
  IF NEW.kind <> 'brief' OR NOT NEW.to_owner OR NEW.from_agent IS NULL THEN RETURN NEW; END IF;
  SELECT id INTO v_hale FROM public.crew_agents WHERE role = 'cfo' AND active LIMIT 1;
  IF NEW.from_agent IS DISTINCT FROM v_hale THEN RETURN NEW; END IF;
  -- only the two reports the charter names; the mail-sweep summaries Hale also sends as "brief" are not these
  IF NEW.body !~* '^\s*(DAILY BRIEFING|WEEKLY REPORT)' THEN RETURN NEW; END IF;
  SELECT string_agg(split_part(a.name, ' ', 1), ', ' ORDER BY a.name) INTO v_missing
    FROM public.crew_agents a
   WHERE a.reports_to = v_hale AND a.active AND position(lower(split_part(a.name, ' ', 1)) IN lower(NEW.body)) = 0;
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Situational Review first: this report says nothing about % (your direct reports). Get each one''s status (op message, or what they already reported in your inbox), reconcile it with the real records, then write the report with a line for each of them; if you have no status for someone, say "no report, status unknown".', v_missing;
  END IF;
  RETURN NEW;
END $f$;
DROP TRIGGER IF EXISTS crew_brief_needs_review ON public.crew_messages;
CREATE TRIGGER crew_brief_needs_review BEFORE INSERT ON public.crew_messages FOR EACH ROW EXECUTE FUNCTION public.crew_brief_needs_review();

-- ── 2. AT MOST THREE AT ONCE ─────────────────────────────────────────────────────────────────────────────────────────────────────
-- crew_wake as it was (20261462), plus: Hale may not have more than 3 people woken by him in flight (pending, or started in the last 20 minutes).
CREATE OR REPLACE FUNCTION public.crew_wake(p_agent uuid, p_target uuid, p_reason text, p_depth integer DEFAULT 0) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE me public.crew_agents; tgt public.crew_agents;
BEGIN
  SELECT * INTO me FROM public.crew_agents WHERE id = p_agent AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown or inactive agent'; END IF;
  SELECT * INTO tgt FROM public.crew_agents WHERE id = p_target AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'that person is not on the team'; END IF;
  IF p_agent = p_target THEN RAISE EXCEPTION 'you cannot wake yourself'; END IF;
  IF NOT (public.crew_is_boss_of(p_agent, p_target) OR public.crew_is_boss_of(p_target, p_agent)) THEN
    RAISE EXCEPTION 'you can wake your own manager or someone who reports to you; for anyone else, write to your manager and they will wake them';
  END IF;
  IF me.role = 'cfo' AND (SELECT count(DISTINCT q.agent_id) FROM public.crew_wake_queue q
        WHERE q.requested_by_agent = p_agent AND q.status IN ('pending', 'fired') AND q.created_at > now() - interval '20 minutes' AND q.agent_id <> p_target) >= 3 THEN
    RAISE EXCEPTION 'three colleagues are already working on what you woke them for: keep it to about three at a time, read their answers first (reconciling more costs more than it returns)';
  END IF;
  RETURN public.crew_enqueue_wake(p_target, 'Woken by ' || me.name || ' (' || me.title || '): ' || p_reason, 'agent', p_agent, p_depth + 1);
END $$;
REVOKE ALL ON FUNCTION public.crew_wake(uuid, uuid, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crew_wake(uuid, uuid, text, integer) TO service_role;

-- ── 3. THE CADENCE ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
-- true when that executive already has a wake waiting (a second one would be merged into it and cut at 1500 characters, so we wait for the next scan)
CREATE OR REPLACE FUNCTION public.crew_wake_waiting(p_slug text) RETURNS boolean LANGUAGE sql STABLE SET search_path = public, pg_temp AS $f$
  SELECT EXISTS (SELECT 1 FROM public.crew_wake_queue q JOIN public.crew_agents a ON a.id = q.agent_id WHERE a.slug = p_slug AND q.status = 'pending')
$f$;
REVOKE ALL ON FUNCTION public.crew_wake_waiting(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.crew_charter_scan() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.crew_settings; v_now timestamptz := now(); v_dow integer := extract(isodow FROM (now() AT TIME ZONE 'Africa/Lagos'))::integer; woken text[] := '{}';
BEGIN
  SELECT * INTO s FROM public.crew_settings WHERE id;
  IF NOT FOUND OR NOT s.watch_events THEN RETURN jsonb_build_object('skipped', 'event watching is off'); END IF;
  IF s.watch_only_online AND (s.owner_seen_at IS NULL OR s.owner_seen_at < v_now - interval '10 minutes') THEN RETURN jsonb_build_object('skipped', 'the owner is offline'); END IF;

  -- Hale: the weekly report (Friday to Monday, Lagos; once per 6 days)
  IF v_dow IN (5, 6, 7, 1) AND NOT ('cfo' = ANY (woken)) AND NOT public.crew_wake_waiting('cfo')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%WEEKLY REPORT:%' AND q.created_at > v_now - interval '6 days')
     AND public.crew_event_wake('cfo', 'WEEKLY REPORT: do your Situational Review first (status from Charles, Charlotte, Amelia, Henry and Arthur; reconcile it with the real records: cash, MRR, open client issues, compliance flags; say plainly what is missing or stale). Then send the owner the weekly report with op message, kind brief, the body starting "WEEKLY REPORT | <date, Lagos>": financial snapshot, client and revenue pipeline, engineering status from Arthur, open flags, recommendations, and one line for each of the five heads (done, found, blocked, or "no report, status unknown"). Plain text, exact numbers, hyphens not em dashes, dot-leaders instead of tables for anything payables-shaped.') THEN
    woken := woken || 'cfo'::text;
  END IF;

  -- Arthur: the improvement review, weekly (read-only: changes only as proposals)
  IF NOT ('engineering_head' = ANY (woken)) AND NOT public.crew_wake_waiting('engineering_head')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%IMPROVEMENT REVIEW:%' AND q.created_at > v_now - interval '7 days')
     AND public.crew_event_wake('engineering_head', 'IMPROVEMENT REVIEW: do not wait to be asked whether anything is broken. Review the systems you own (SubSync, kd-ops-hub/KDOps, kdpay and the Supabase projects behind them), read-only, and send Hale your running list: suggested upgrades, technical debt and risks, each with a plain-language read on urgency and cost (does it bring revenue or cut a real cost? if neither, say it is interesting-but-not-urgent). Infrastructure and code items may also go to the owner directly. Change nothing yourself: anything to change is a proposal the owner approves.') THEN
    woken := woken || 'engineering_head'::text;
  END IF;

  -- the charter's live case, once: SubSync is built, approved on the GHL Marketplace, zero paying clients. Rule out the product as the blocker before a second extension.
  IF NOT ('engineering_head' = ANY (woken)) AND NOT public.crew_wake_waiting('engineering_head')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%SUBSYNC AUDIT (%')
     AND public.crew_event_wake('engineering_head', 'SUBSYNC AUDIT (the charter''s live case): SubSync is built, approved on the GHL Marketplace and has zero paying clients. Before any second extension, audit the existing SubSync repo (read-only) and its marketplace listing: onboarding friction for a self-serve install, feature parity against comparable GHL marketplace apps, and whether the product itself is the blocker. Report to Hale in plain language with the evidence (files, listing text) and say what you could not verify. Hale works the distribution side in parallel. No second extension is proposed until this is done.') THEN
    woken := woken || 'engineering_head'::text;
  END IF;
  IF NOT ('cfo' = ANY (woken)) AND NOT public.crew_wake_waiting('cfo')
     AND NOT EXISTS (SELECT 1 FROM public.crew_wake_queue q WHERE q.reason LIKE '%SUBSYNC DISTRIBUTION (%')
     AND public.crew_event_wake('cfo', 'SUBSYNC DISTRIBUTION (the charter''s live case): SubSync is approved on the GHL Marketplace and has zero paying clients. Zero conversions after approval is far more often a distribution problem than a product problem. While Arthur audits the product, work the distribution side: positioning, pricing, whether SubSync has been pushed through GHL''s own promotion channels and agency-owner communities rather than left on the marketplace to be found. Then, with Arthur''s audit, bring the owner a diagnosis and options. Nothing is spent or posted without his approval, and no second extension is approved until both of you have ruled the first one''s failure mode out.') THEN
    woken := woken || 'cfo'::text;
  END IF;

  RETURN jsonb_build_object('woken', woken);
END $$;
REVOKE ALL ON FUNCTION public.crew_charter_scan() FROM PUBLIC, anon, authenticated;

DO $$ BEGIN PERFORM cron.unschedule('crew_charter_scan'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
SELECT cron.schedule('crew_charter_scan', '*/5 * * * *', $$SELECT public.crew_charter_scan()$$);

-- ── 4. "THE CFO" NOW NAMES HALE, in what is live (prompts, personas, company knowledge). Not in history. ────────────────────────────────────
DO $mig$
DECLARE
  n_p integer; n_i integer; n_k integer;
  -- a quoted "the CFO" (the charter paragraph explaining the rename) is left alone
  v_re constant text := '(?<!")\m[Tt]he CFO\M';
  v_new constant text := 'Hale (Chief of Staff)';
BEGIN
  UPDATE public.crew_agent_private SET persona = regexp_replace(persona, v_re, v_new, 'g'), updated_at = now() WHERE persona ~ v_re;
  GET DIAGNOSTICS n_p = ROW_COUNT;
  UPDATE public.crew_agent_private SET instructions = regexp_replace(instructions, v_re, v_new, 'g'), updated_at = now() WHERE instructions ~ v_re;
  GET DIAGNOSTICS n_i = ROW_COUNT;
  UPDATE public.crew_knowledge SET body = left(regexp_replace(body, v_re, v_new, 'g'), 20000), updated_at = now() WHERE topic NOT IN ('charter', 'charter-log') AND body ~ v_re;
  GET DIAGNOSTICS n_k = ROW_COUNT;
  INSERT INTO public.crew_knowledge (topic, body) VALUES ('charter-log', 'KDOffice charter, part 2 (migration 20261507): "the CFO" rewritten to "Hale (Chief of Staff)" in ' || n_p || ' persona(s), ' || n_i || ' instruction set(s) and ' || n_k || ' company-knowledge topic(s). Messages, notes and proposals were not touched (they are the history).')
  ON CONFLICT (topic) DO UPDATE SET body = left(public.crew_knowledge.body || E'\n\n' || EXCLUDED.body, 20000), updated_at = now();
END
$mig$;
