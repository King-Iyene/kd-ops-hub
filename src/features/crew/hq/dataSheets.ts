// Pure helpers for the three screens built on the 2026-12-03 tables: data sheets, access requests and the schedules list.

export interface SheetRow { slug: string; title: string; columns: unknown[]; rows: unknown[]; note: string; updated_at: string; updated_by_agent: string | null }

/** Show any saved value as short text (numbers keep their digits, objects become JSON, empty is a dash). */
export function cell(v: unknown): string {
  if (v === null || v === undefined || v === '') return '-';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
  if (typeof v === 'object') { try { return JSON.stringify(v).slice(0, 120); } catch { return '-'; } }
  return String(v).slice(0, 200);
}

/** A sheet's rows as lists of text, one per column. A row saved as an object is read by column name; a short row is padded. */
export function sheetGrid(s: Pick<SheetRow, 'columns' | 'rows'>): { head: string[]; body: string[][] } {
  const head = (s.columns ?? []).map((c) => cell(c));
  const body = (s.rows ?? []).slice(0, 500).map((r) => {
    if (Array.isArray(r)) return head.map((_, i) => cell(r[i]));
    if (r && typeof r === 'object') return head.map((h) => cell((r as Record<string, unknown>)[h]));
    return head.map((_, i) => (i === 0 ? cell(r) : '-'));
  });
  return { head, body };
}

/** A sheet is old when nobody has refreshed it for `days` days. */
export const sheetIsOld = (updatedAt: string, now: number, days = 14) => now - Date.parse(updatedAt) > days * 86_400_000;

export interface AccessRequest { id: string; agent_id: string; what: string; why: string; status: 'open' | 'granted' | 'declined'; decision_note: string | null; created_at: string; decided_at: string | null }

/** For one open request: how many times the same thing was asked before (any agent, any status). Three or more is a pattern, so unlock it for good rather than answering each time. */
export function askedBefore(req: AccessRequest, all: AccessRequest[]): number {
  const key = req.what.trim().toLowerCase();
  return all.filter((r) => r.id !== req.id && r.what.trim().toLowerCase() === key).length;
}
export const UNLOCK_AFTER = 2;
export const suggestUnlock = (req: AccessRequest, all: AccessRequest[]) => askedBefore(req, all) >= UNLOCK_AFTER;

export interface ScheduleRow { jobid?: number; editable?: boolean; jobname: string; schedule: string; active: boolean; last_run: string | null; last_status: string | null; last_message: string | null }

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A cron line in plain words for the common shapes; anything else is shown as written. Times are in UTC, which is how the database runs them. */
export function cronWords(expr: string): string {
  const p = expr.trim().split(/\s+/);
  if (p.length !== 5) return expr;
  const [m, h, dom, mon, dow] = p;
  const two = (n: string) => n.padStart(2, '0');
  if (expr.trim() === '* * * * *') return 'Every minute';
  if (/^\*\/\d+$/.test(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') return `Every ${m.slice(2)} minutes`;
  if (/^\d+$/.test(m) && h === '*' && dom === '*' && mon === '*' && dow === '*') return m === '0' ? 'Every hour' : `Every hour at minute ${m}`;
  if (/^\d+$/.test(m) && /^\d+$/.test(h) && mon === '*') {
    const at = `${two(h)}:${two(m)} UTC`;
    if (dom === '*' && dow === '*') return `Every day at ${at}`;
    if (dom === '*' && /^[0-6]$/.test(dow)) return `Every ${DOW[Number(dow)]} at ${at}`;
    if (dom === '*' && dow === '1-5') return `Weekdays at ${at}`;
    if (/^\d+$/.test(dom) && dow === '*') return `On day ${dom} of each month at ${at}`;
  }
  return expr;
}

/** A job that has never run, or whose last run failed, or that is switched off, needs a look. */
export function scheduleHealth(r: ScheduleRow): 'off' | 'failed' | 'never' | 'ok' {
  if (!r.active) return 'off';
  if (!r.last_run) return 'never';
  return r.last_status === 'failed' ? 'failed' : 'ok';
}
