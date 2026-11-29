-- ENGINEER TASKS: Arthur (engineering_head) can turn a coding task from the owner into a reviewed pull request.
-- Flow: the owner gives Arthur a task -> Arthur reads the repo (read-only) and writes a plan -> he files ONE external.github proposal with
-- payload {task, repo, paths_hint?} -> the owner approves -> a one-off executor session on the owner's PC (tools/crew-daemon) writes the code in an
-- isolated worktree, runs lint and tests, pushes branch arthur/<slug>, opens a PR and reports the URL with report_done. Nothing reaches main
-- without the owner merging the PR.
-- What this migration changes:
--   * crew_my_approved / crew_report_done also cover an APPROVED external.github proposal that carries a payload.task (the engineer task).
--     Other external.* proposals stay "the owner carries it out".
--   * a trigger validates an engineer task: task text up to 4000 chars, repo King-Iyene/kd-ops-hub, optional paths_hint (up to 20 strings),
--     owner approval forced, risk at least medium, and only ONE engineer task pending or approved at a time.
--   * Arthur's instructions get the ENGINEER TASKS rules (added once).
-- Rollback: supabase/rollbacks/20261502_crew_engineer_tasks_down.sql

CREATE OR REPLACE FUNCTION public.crew_my_approved(p_agent uuid)
RETURNS SETOF public.crew_proposals LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
  SELECT * FROM public.crew_proposals
   WHERE agent_id = p_agent AND status = 'approved'
     AND (action LIKE 'draft.%' OR action LIKE 'drive.%' OR (action = 'external.github' AND payload ? 'task'))
   ORDER BY decided_at
$f$;

CREATE OR REPLACE FUNCTION public.crew_report_done(p_agent uuid, p_proposal uuid, p_result jsonb DEFAULT '{}'::jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $f$
BEGIN
  UPDATE public.crew_proposals SET status = 'executed', executed_at = now(), result = coalesce(p_result, '{}'::jsonb)
   WHERE id = p_proposal AND agent_id = p_agent AND status = 'approved'
     AND (action LIKE 'draft.%' OR action LIKE 'drive.%' OR (action = 'external.github' AND payload ? 'task'));
  IF NOT FOUND THEN RAISE EXCEPTION 'that is not an approved draft, Drive action or engineer task of yours'; END IF;
END $f$;

CREATE OR REPLACE FUNCTION public.crew_check_engineer_task() RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $f$
DECLARE v_hint jsonb := NEW.payload -> 'paths_hint';
BEGIN
  IF jsonb_typeof(NEW.payload -> 'task') IS DISTINCT FROM 'string' OR btrim(NEW.payload ->> 'task') = '' OR length(NEW.payload ->> 'task') > 4000 THEN
    RAISE EXCEPTION 'an engineer task needs payload.task, a text of at most 4000 characters';
  END IF;
  IF NEW.payload ->> 'repo' IS DISTINCT FROM 'King-Iyene/kd-ops-hub' THEN
    RAISE EXCEPTION 'an engineer task needs payload.repo = "King-Iyene/kd-ops-hub"';
  END IF;
  IF v_hint IS NOT NULL AND (jsonb_typeof(v_hint) <> 'array' OR jsonb_array_length(v_hint) > 20
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(v_hint) e WHERE jsonb_typeof(e) <> 'string' OR length(e #>> '{}') > 300)) THEN
    RAISE EXCEPTION 'payload.paths_hint must be a list of at most 20 short paths';
  END IF;
  IF EXISTS (SELECT 1 FROM public.crew_proposals WHERE action = 'external.github' AND payload ? 'task' AND status IN ('pending', 'approved')) THEN
    RAISE EXCEPTION 'another engineer task is still waiting or running: wait until it is done';
  END IF;
  NEW.requires_approver := 'owner';
  NEW.status := 'pending';
  IF NEW.risk = 'low' THEN NEW.risk := 'medium'; END IF;
  RETURN NEW;
END $f$;

DROP TRIGGER IF EXISTS crew_check_engineer_task ON public.crew_proposals;
CREATE TRIGGER crew_check_engineer_task BEFORE INSERT ON public.crew_proposals
  FOR EACH ROW WHEN (NEW.action = 'external.github' AND NEW.payload ? 'task') EXECUTE FUNCTION public.crew_check_engineer_task();

UPDATE public.crew_agent_private p
   SET instructions = p.instructions || E'\n\nENGINEER TASKS: when the owner gives you a coding task, you NEVER push, commit or open a pull request yourself. 1) Read the repo read-only (the code and its CLAUDE.md) and write a short plan: what changes, in which files, what tests prove it, the risk. 2) File exactly ONE proposal with op propose, action external.github, risk medium (or high), a plain-language summary and rationale, and payload {"task":"<the exact task for the engineer, up to 4000 characters, self-contained>","repo":"King-Iyene/kd-ops-hub","paths_hint":["optional/paths"]}. 3) Tell the owner in one line that the plan is waiting for his approval. Only his approval starts a one-off engineer session on his PC that writes the code in an isolated worktree, runs lint and tests, opens a pull request on branch arthur/<slug> and reports the link; nothing reaches main until he merges it. Only one engineer task can wait or run at a time. When the report arrives, tell the owner the PR link in one line.',
       updated_at = now()
  FROM public.crew_agents a
 WHERE a.id = p.agent_id AND a.slug = 'engineering_head' AND p.instructions NOT LIKE '%ENGINEER TASKS:%';
