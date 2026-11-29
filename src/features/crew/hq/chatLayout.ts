// The pure rules of the chat layout: day separators, grouping of consecutive messages, when to scroll to the newest, and the one-line status above the box.
import type { CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import { PICKUP_LABEL, type Pickup } from './logic';

type Msg = Pick<CrewMessage, 'id' | 'from_agent' | 'created_at'>;

export type ChatRow<T extends Msg = Msg> =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'msg'; key: string; m: T; mine: boolean; first: boolean; last: boolean };

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today", "Yesterday", or the weekday and date. */
export function dayLabel(d: Date, now: Date): string {
  if (sameDay(d, now)) return 'Today';
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}

/**
 * Rows for the thread, oldest first: a separator when the day changes, and each message marked as first / last of its group. A group is consecutive
 * messages from the same side (you, or the agent) on the same day, less than `gapMinutes` apart; only the last one of a group shows its time.
 */
export function chatRows<T extends Msg>(thread: readonly T[], now: Date, gapMinutes = 5): ChatRow<T>[] {
  const rows: ChatRow<T>[] = [];
  let prev: T | null = null;
  for (let i = 0; i < thread.length; i++) {
    const m = thread[i];
    const d = new Date(m.created_at);
    const newDay = !prev || !sameDay(new Date(prev.created_at), d);
    if (newDay) rows.push({ kind: 'day', key: 'day:' + m.id, label: dayLabel(d, now) });
    const mine = m.from_agent === null;
    const together = (p: T | null, q: T) => !!p && sameDay(new Date(p.created_at), new Date(q.created_at)) && (p.from_agent === null) === (q.from_agent === null) && Math.abs(Date.parse(q.created_at) - Date.parse(p.created_at)) < gapMinutes * 60_000;
    const next = thread[i + 1] ?? null;
    rows.push({ kind: 'msg', key: m.id, m, mine, first: newDay || !together(prev, m), last: !next || !together(m, next) });
    prev = m;
  }
  return rows;
}

/** Is the reader close enough to the bottom that a new message should simply scroll into view? */
export function isNearBottom(el: { scrollTop: number; clientHeight: number; scrollHeight: number }, threshold = 96): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
}

/**
 * What to do when the thread changes. Opening always goes to the newest. Afterwards: a message you just sent, or any message while you are already near the
 * bottom, scrolls down; otherwise the reader is left where he is and offered a "jump to latest" button.
 */
export function scrollAction(i: { opened: boolean; prevCount: number; nextCount: number; lastIsMine: boolean; nearBottom: boolean }): 'bottom' | 'pill' | 'none' {
  if (i.opened) return 'bottom';
  if (i.nextCount <= i.prevCount) return 'none';
  return i.lastIsMine || i.nearBottom ? 'bottom' : 'pill';
}

/** The slim line above the box: where the last thing you wrote has got to. null when you have not written yet. */
export function chatStatus(thread: readonly Msg[], pickup: Pickup, firstName: string): { text: string; tone: 'ok' | 'warn' | 'signal' | 'risk' | 'neutral' } | null {
  let lastMine: Msg | undefined;
  for (const m of thread) if (m.from_agent === null && (!lastMine || Date.parse(m.created_at) > Date.parse(lastMine.created_at))) lastMine = m;
  if (!lastMine) return null;
  const reply = thread.find((m) => m.from_agent !== null && Date.parse(m.created_at) > Date.parse(lastMine!.created_at));
  if (reply) return { text: `Replied ${ago(reply.created_at)}`, tone: 'ok' };
  if (pickup === 'idle') return { text: `Sent ${Date.now() - Date.parse(lastMine.created_at) < 90_000 ? 'just now' : ago(lastMine.created_at)}: ${firstName} reads it on the next run`, tone: 'neutral' };
  return { text: PICKUP_LABEL[pickup], tone: pickup === 'queued' || pickup === 'paused' ? 'warn' : pickup === 'working' || pickup === 'woken' ? 'signal' : 'risk' };
}
