-- "Not needed" / "Dismiss" on a question or card was remembered only in the browser it was pressed in, so on another browser or device (or after the cache was cleared) the same old
-- item came back. The owner's dismissals are now saved in the database: one list on the single crew_settings row (the newest 500), changed only through the two owner-only functions below.
-- Rollback: supabase/rollbacks/20261519_crew_dismissals_saved_down.sql
ALTER TABLE public.crew_settings ADD COLUMN IF NOT EXISTS dismissed_ids uuid[] NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.crew_dismiss_items(p_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can dismiss items'; END IF;
  IF p_ids IS NULL OR cardinality(p_ids) = 0 OR cardinality(p_ids) > 500 THEN RETURN; END IF;
  UPDATE public.crew_settings s SET dismissed_ids = (
    SELECT coalesce(array_agg(x ORDER BY ord), '{}') FROM (
      SELECT x, min(ord) ord FROM unnest(s.dismissed_ids || p_ids) WITH ORDINALITY AS t(x, ord) GROUP BY x ORDER BY min(ord) DESC LIMIT 500) q)
   WHERE s.id AND NOT (s.dismissed_ids @> p_ids);
END $$;

CREATE OR REPLACE FUNCTION public.crew_restore_item(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.crew_is_owner() THEN RAISE EXCEPTION 'only the owner can restore items'; END IF;
  UPDATE public.crew_settings SET dismissed_ids = array_remove(dismissed_ids, p_id) WHERE id AND dismissed_ids @> ARRAY[p_id];
END $$;

REVOKE ALL ON FUNCTION public.crew_dismiss_items(uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crew_restore_item(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_dismiss_items(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.crew_restore_item(uuid) TO authenticated;
