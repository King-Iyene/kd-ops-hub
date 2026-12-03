DROP TRIGGER IF EXISTS tm_tasks_move_children ON public.tm_tasks;
DROP FUNCTION IF EXISTS public.tm_tasks_move_children();
CREATE OR REPLACE FUNCTION public.tm_tasks_subtask_guard()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_parent public.tm_tasks%ROWTYPE;
BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.parent_id = NEW.id THEN RAISE EXCEPTION 'A task cannot be its own subtask'; END IF;
  SELECT * INTO v_parent FROM public.tm_tasks WHERE id = NEW.parent_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Parent task not found'; END IF;
  IF v_parent.parent_id IS NOT NULL THEN RAISE EXCEPTION 'Subtasks can only be one level deep'; END IF;
  NEW.list_id := v_parent.list_id;
  RETURN NEW;
END $$;
ALTER TABLE public.tm_tables DROP COLUMN IF EXISTS archived_at;
ALTER TABLE public.tm_lists DROP COLUMN IF EXISTS archived_at;
ALTER TABLE public.tm_folders DROP COLUMN IF EXISTS archived_at;
