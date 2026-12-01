DROP FUNCTION IF EXISTS public.crew_dismiss_items(uuid[]);
DROP FUNCTION IF EXISTS public.crew_restore_item(uuid);
ALTER TABLE public.crew_settings DROP COLUMN IF EXISTS dismissed_ids;
