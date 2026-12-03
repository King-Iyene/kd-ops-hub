-- Task module: (1) subtasks can have subtasks (Task, Subtask, Sub-subtask, up to 5 levels in all);
--              (2) spaces (tm_folders), lists (tm_lists) and tables (tm_tables) can be archived and restored.

-- 1. Nesting. The old guard allowed one level only. A subtask always lives in its parent's list; a task can never be placed under itself or under
--    one of its own descendants (that would make a loop); and the chain is capped so a tree stays readable.
CREATE OR REPLACE FUNCTION public.tm_tasks_subtask_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_parent public.tm_tasks%ROWTYPE;
  v_depth integer := 1;
  v_cur uuid;
  v_sub_height integer := 0;
BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.parent_id = NEW.id THEN RAISE EXCEPTION 'A task cannot be its own subtask'; END IF;
  SELECT * INTO v_parent FROM public.tm_tasks WHERE id = NEW.parent_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Parent task not found'; END IF;
  -- walk up from the parent: count the levels above, and refuse a loop
  v_cur := NEW.parent_id;
  WHILE v_cur IS NOT NULL LOOP
    IF v_cur = NEW.id THEN RAISE EXCEPTION 'A task cannot be placed under one of its own subtasks'; END IF;
    v_depth := v_depth + 1;
    IF v_depth > 6 THEN EXIT; END IF;
    SELECT parent_id INTO v_cur FROM public.tm_tasks WHERE id = v_cur;
  END LOOP;
  -- how many levels already hang under the task being moved (0 for a new one)
  IF TG_OP = 'UPDATE' THEN
    WITH RECURSIVE sub AS (
      SELECT id, 1 AS h FROM public.tm_tasks WHERE parent_id = NEW.id
      UNION ALL SELECT t.id, s.h + 1 FROM public.tm_tasks t JOIN sub s ON t.parent_id = s.id WHERE s.h < 6
    ) SELECT coalesce(max(h), 0) INTO v_sub_height FROM sub;
  END IF;
  IF v_depth + v_sub_height > 5 THEN RAISE EXCEPTION 'Subtasks can go 5 levels deep at most (task, subtask, sub-subtask and so on)'; END IF;
  NEW.list_id := v_parent.list_id;
  RETURN NEW;
END $$;

-- when a task moves to another list, everything under it moves with it
CREATE OR REPLACE FUNCTION public.tm_tasks_move_children()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.list_id IS DISTINCT FROM OLD.list_id THEN
    UPDATE public.tm_tasks SET list_id = NEW.list_id WHERE parent_id = NEW.id AND list_id IS DISTINCT FROM NEW.list_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tm_tasks_move_children ON public.tm_tasks;
CREATE TRIGGER tm_tasks_move_children AFTER UPDATE OF list_id ON public.tm_tasks FOR EACH ROW EXECUTE FUNCTION public.tm_tasks_move_children();

-- 2. Archive. Archiving only sets a date (nothing is deleted): the space, list or table leaves the sidebar and the pickers and shows on the Archived page,
--    where it can be restored. A space that is archived hides everything inside it, which keeps its own lists' state for when it is restored.
ALTER TABLE public.tm_folders ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.tm_lists ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE public.tm_tables ADD COLUMN IF NOT EXISTS archived_at timestamptz;
CREATE INDEX IF NOT EXISTS tm_folders_archived_idx ON public.tm_folders (archived_at);
CREATE INDEX IF NOT EXISTS tm_lists_archived_idx ON public.tm_lists (archived_at);
CREATE INDEX IF NOT EXISTS tm_tables_archived_idx ON public.tm_tables (archived_at);
