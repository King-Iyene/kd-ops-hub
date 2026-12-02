// The daily huddle bell. One place for the time: change it here. Purely a clock rule, no network, no tables.
export const HUDDLE = {
  /** the company's time zone (the same one the usage limits use) */
  timeZone: 'Africa/Lagos',
  hour: 9,
  minute: 0,
  /** Monday to Friday (0 = Sunday) */
  days: [1, 2, 3, 4, 5],
  /** the head of people still goes to ring it if the office is opened up to this many minutes late */
  graceMinutes: 10,
  /** who rings it */
  ringerSlug: 'people_head',
} as const;

/** Where the bell stands: the lounge by the boardroom (an open floor tile in the Executive Wing). */
export const BELL = { x: 37.5, y: 25.5 };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** The date, weekday and minutes since midnight in the company's time zone. */
export function zonedParts(now: Date, timeZone: string = HUDDLE.timeZone): { date: string; weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, weekday: WEEKDAYS.indexOf(get('weekday')), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

/**
 * The key of today's huddle (the date) while it is due: a working day, from the huddle time until the grace period is over, and not rung yet.
 * null at any other time.
 */
export function huddleDue(now: Date, rungKey: string | null, cfg: Omit<typeof HUDDLE, 'ringerSlug' | 'days'> & { days: readonly number[] } = HUDDLE): string | null {
  const z = zonedParts(now, cfg.timeZone);
  if (!cfg.days.includes(z.weekday)) return null;
  const start = cfg.hour * 60 + cfg.minute;
  if (z.minutes < start || z.minutes >= start + cfg.graceMinutes) return null;
  return z.date === rungKey ? null : z.date;
}
