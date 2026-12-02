-- public.budgets has a set_updated_at trigger (BEFORE UPDATE) but no updated_at column, so every UPDATE of a budget fails with
-- 'record "new" has no field "updated_at"': that breaks approving, locking or editing a budget in the app and blocks the crew from updating one.
-- The table is empty today. Add the column the trigger already expects. Safe to run twice.
-- Rollback: supabase/rollbacks/20261531_budgets_updated_at_down.sql
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
