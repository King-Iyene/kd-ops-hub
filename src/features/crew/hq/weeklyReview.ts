// MEMORY → Weekly review: the week in a few numbers, and a clean-up list you can apply in one press. Pure helpers; the screen only reads.
import type { CrewNote, CrewRun } from '../crewDb';
import { checkNotes, type NoteIssue } from './notesCheck';

export interface WeekNumbers { runs: number; okRuns: number; failedRuns: number; learned: number; autoChanges: number; openAccess: number }

const WEEK = 7 * 86_400_000;

export function weekNumbers(input: { runs: Pick<CrewRun, 'started_at' | 'ok'>[]; learned: { created_at: string }[]; autoChanges: { at: string }[]; openAccess: number }, now: number): WeekNumbers {
  const inWeek = (t: string) => { const m = Date.parse(t); return Number.isFinite(m) && now - m <= WEEK; };
  const runs = input.runs.filter((r) => inWeek(r.started_at));
  const okRuns = runs.filter((r) => r.ok === true).length;
  return { runs: runs.length, okRuns, failedRuns: runs.filter((r) => r.ok === false).length, learned: input.learned.filter((n) => inWeek(n.created_at)).length, autoChanges: input.autoChanges.filter((c) => inWeek(c.at)).length, openAccess: input.openAccess };
}

/** Notes that are safe to retire in one go: a repeat (keep one) or an old fact. A contradiction or a promise is never in this list: those need a person to choose. */
export function safeCleanup(notes: CrewNote[], now = Date.now()): { issues: NoteIssue[]; ids: string[] } {
  const issues = checkNotes(notes, now).filter((i) => i.type === 'duplicate' || i.type === 'stale');
  const ids = Array.from(new Set(issues.map((i) => i.suggestRetire).filter(Boolean)));
  return { issues, ids };
}
