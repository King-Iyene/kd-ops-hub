-- Removes the column again. Note: this puts back the bug (every UPDATE of a budget fails because the set_updated_at trigger needs the column).
ALTER TABLE public.budgets DROP COLUMN IF EXISTS updated_at;
