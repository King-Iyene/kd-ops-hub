// Turns a plain choice ("every day at 18:00 my time") into the cron line the database runs. The database runs in UTC, so the time you pick in your own
// time zone is converted, and a day shift (late evening here is already tomorrow in UTC) moves the weekday too.

export type ScheduleSpec =
  | { kind: 'minutes'; every: 5 | 10 | 15 | 30 }
  | { kind: 'hourly'; minute: number }
  | { kind: 'daily'; hour: number; minute: number }
  | { kind: 'weekdays'; hour: number; minute: number }
  | { kind: 'weekly'; dow: number; hour: number; minute: number };

const int = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.trunc(Number.isFinite(n) ? n : lo)));

/** Local clock time to UTC. `offsetMin` = minutes this place is AHEAD of UTC (Lagos is 60). Returns the UTC hour and minute and how many days the date moves (-1, 0 or 1). */
export function toUtc(hour: number, minute: number, offsetMin: number): { hour: number; minute: number; dayShift: number } {
  const total = int(hour, 0, 23) * 60 + int(minute, 0, 59) - Math.trunc(offsetMin);
  const dayShift = Math.floor(total / 1440);
  const t = ((total % 1440) + 1440) % 1440;
  return { hour: Math.floor(t / 60), minute: t % 60, dayShift };
}

/** The cron line (UTC) for a choice made in local time. */
export function buildCron(spec: ScheduleSpec, offsetMin: number): string {
  if (spec.kind === 'minutes') return `*/${spec.every} * * * *`;
  if (spec.kind === 'hourly') return `${int(spec.minute, 0, 59)} * * * *`;
  const u = toUtc(spec.hour, spec.minute, offsetMin);
  const day = (d: number) => (((d + u.dayShift) % 7) + 7) % 7;
  if (spec.kind === 'daily') return `${u.minute} ${u.hour} * * *`;
  if (spec.kind === 'weekly') return `${u.minute} ${u.hour} * * ${day(int(spec.dow, 0, 6))}`;
  return u.dayShift === 0 ? `${u.minute} ${u.hour} * * 1-5` : `${u.minute} ${u.hour} * * ${[1, 2, 3, 4, 5].map(day).sort((a, b) => a - b).join(',')}`;
}

/** Minutes this browser's clock is ahead of UTC. */
export const localOffsetMinutes = (d = new Date()) => -d.getTimezoneOffset();

/** The same rule the database applies: nothing faster than every 5 minutes unless the job already was. Used to warn before saving. */
export function gapMinutes(expr: string): number {
  const m = expr.trim().split(/\s+/)[0] ?? '';
  if (m === '*') return 1;
  if (/^\*\/\d+$/.test(m)) return Math.max(1, Number(m.slice(2)));
  if (/^\d+-\d+/.test(m)) return 1;
  if (m.includes(',')) return Math.max(1, Math.floor(60 / m.split(',').length));
  return 60;
}
export const tooOften = (next: string, current: string) => gapMinutes(next) < 5 && gapMinutes(next) < gapMinutes(current);

/** Five fields of digits and * / , - only (the database checks again). */
export const looksLikeCron = (s: string) => s.length <= 60 && /^[0-9*/,-]+( [0-9*/,-]+){4}$/.test(s.trim());
