-- Previous behaviour returned every topic to every agent; restore by redefining crew_get_knowledge without crew_knowledge_allowed.
DROP FUNCTION IF EXISTS public.crew_knowledge_allowed(text, text) CASCADE;
