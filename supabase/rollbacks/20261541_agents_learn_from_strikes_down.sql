-- Undo 20261541: remove the standing paragraph. The longer strike note in crew_report_mistake stays (harmless); re-apply 20261540-era wording by hand if wanted.
UPDATE public.crew_agent_private p
   SET instructions = regexp_replace(p.instructions, 'STANDARD OF WORK \(owner, 2026-12-03\):[^\n]*\n\n', ''), updated_at = now()
 WHERE p.instructions LIKE '%STANDARD OF WORK (owner, 2026-12-03)%';
