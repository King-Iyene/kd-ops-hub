// Turns what the daemon reports (and what the database knows about the queue) into a short list of PLAIN problems, each with why it happens and what to do.
// Red = the agents are stopped or at risk. Amber = something to know, nothing is stopped. An empty list means all is well.
import type { DaemonEvent, DaemonHealth } from '../useCrew';

export type Severity = 'red' | 'amber';
export interface Problem { id: string; severity: Severity; title: string; why: string; fix: string; detail?: string; at?: string; count?: number }

const NOT_CONNECTED_AFTER_S = 600;   // no report for 10 minutes

const KIND: Record<string, { severity: Severity; title: string; why: string; fix: string }> = {
  login: { severity: 'red', title: 'Claude is not signed in on the PC', why: 'The Claude login on the PC expired or was signed out.', fix: 'On the PC, open Crew HQ → Agents → Token usage → Claude accounts and press Sign in again (or, for the normal login, type claude in a PowerShell window and sign in).' },
  busy: { severity: 'amber', title: 'Claude was overloaded for a moment', why: 'Claude’s servers were busy. This passes by itself.', fix: 'Nothing to do. The next task tries again.' },
  network: { severity: 'amber', title: 'The computer could not reach the internet or the system', why: 'The connection dropped, or a firewall or VPN is in the way.', fix: 'Check that computer’s internet. If it keeps happening, turn off any VPN or proxy on it.' },
  timeout: { severity: 'amber', title: 'A task took too long and was stopped', why: 'The agent worked longer than the time limit (10 minutes by default).', fix: 'Ask the agent for a smaller piece of work.' },
  connector: { severity: 'red', title: 'An agent could not use Drive, Zoho or another connector', why: 'The Claude account the agents run on does not have that connector turned on. Each Claude account has its own connectors.', fix: 'Sign in to that account on claude.ai and connect the same connectors (Google Drive, Zoho) there, or switch back to the account that has them.' },
  missing: { severity: 'red', title: 'Claude Code is not installed on the agents’ computer', why: 'The agents could not start Claude.', fix: 'Press Set up a computer again on that computer. It installs what is missing.' },
  disk: { severity: 'red', title: 'The computer’s disk is full', why: 'There is no space left to work in.', fix: 'Free up space on that computer (empty the Recycle Bin, delete old downloads), then the agents continue.' },
  update: { severity: 'amber', title: 'The agents could not update themselves', why: 'The newest version could not be downloaded (no internet, or the website was busy).', fix: 'Usually it tries again by itself in 10 minutes. If it stays, press Set up a computer again on that computer.' },
  sync: { severity: 'amber', title: 'The Claude accounts could not be checked', why: 'A request to the system failed.', fix: 'Usually temporary. If it stays, press Set up a computer again on that computer.' },
  key: { severity: 'red', title: 'A key is rejected', why: 'An agent’s key was cancelled.', fix: 'Press Set up a computer again (above) on the agents’ computer. It makes fresh keys.' },
  failed: { severity: 'amber', title: 'A task failed', why: 'An agent’s session ended with an error.', fix: 'Read the detail below. If the same one keeps coming back, send it to Claude.' },
  info: { severity: 'amber', title: 'A note from the agents’ computer', why: '', fix: '' },
};

/** The same message several times becomes one line with a count. */
function groupEvents(events: DaemonEvent[]): { e: DaemonEvent; count: number }[] {
  const out: { e: DaemonEvent; count: number }[] = [];
  for (const e of events) {
    const hit = out.find((x) => x.e.kind === e.kind && x.e.text === e.text);
    if (hit) hit.count += 1; else out.push({ e, count: 1 });
  }
  return out;
}

export function problemsOf(h: DaemonHealth | undefined, now = Date.now()): Problem[] {
  if (!h) return [];
  const list: Problem[] = [];
  if (!h.reported) {
    list.push({ id: 'none', severity: 'red', title: 'No computer has connected yet', why: 'No computer has reported in.', fix: 'Press Set up a computer (above) on the computer that should run the agents.' });
    return list;
  }
  const off = (h.seconds_ago ?? 0) > NOT_CONNECTED_AFTER_S;
  if (off) {
    list.push({ id: 'off', severity: 'red', title: 'The agents’ computer is not connected', why: `No report for ${Math.round((h.seconds_ago ?? 0) / 60)} minutes: the computer is off or asleep, or the agents stopped.`, fix: 'Wake or switch on the computer: the agents restart by themselves within about 2 minutes. If they do not, double-click “Start KD Ops agents” on its desktop (or press Set up a computer again).' });
  }
  if (h.limit) {
    const resets = h.limit.resets_at ? new Date(h.limit.resets_at).getTime() : null;
    const over = resets !== null && resets <= now;
    if (over) {
      // an older report that is still on screen: the limit has reset, so the agents are already carrying on by themselves (a new report replaces this one within seconds)
      list.push({ id: 'limit', severity: 'amber', title: 'The Claude usage limit has reset', why: 'The agents pick the waiting work up again on their own; nothing for you to do.', fix: 'If this stays for more than a few minutes, the limit was reached again: the next report will say so.', detail: h.limit.text, at: h.limit.at });
    } else {
      const when = resets ? `It resets at ${new Date(resets).toLocaleString()}.` : 'Claude did not say when it resets, so the agents try again every 10 minutes.';
      list.push({ id: 'limit', severity: 'red', title: 'The Claude account in use has run out of usage', why: `The agents wait; nothing is switched for you. ${when}`, fix: 'Switch to your other Claude account yourself in Agents → Token usage → Account the agents use, or wait for the reset. Messages you send meanwhile queue up and run later.', detail: h.limit.text, at: h.limit.at });
    }
  }
  if (!off) {
    for (const a of h.agents ?? []) {
      if (a.state === 'rejected') list.push({ id: `key-${a.slug}`, severity: 'red', title: `${a.name.split(' ')[0]}’s key is rejected`, why: `${a.name.split(' ')[0]} cannot run on the PC: their key was cancelled.`, fix: 'Press Set up a computer again (above) on the agents’ computer. It makes fresh keys.' });
      else if (a.state === 'missing') list.push({ id: `nokey-${a.slug}`, severity: 'red', title: `${a.name.split(' ')[0]} has no key on the computer`, why: `The computer has no key for ${a.name.split(' ')[0]}, so they never run.`, fix: 'Press Set up a computer again (above) on the agents’ computer.' });
    }
  }
  if ((h.pcs?.length ?? 0) > 1) list.push({ id: 'two-pcs', severity: 'red', title: 'The agents are running on two computers', why: `Both ${h.pcs?.map((x) => x || 'one without a name').join(' and ')} are reporting, so they would pick up the same work.`, fix: 'On the computer you do not use, open Stop the agents on an old computer (above) and use the stop file.' });
  const q = h.queue;
  if (q && !off && q.waiting > 0 && q.oldest_minutes >= 15 && !h.limit) list.push({ id: 'stuck', severity: 'amber', title: `${q.waiting} task${q.waiting === 1 ? ' is' : 's are'} waiting, the oldest for ${q.oldest_minutes} minutes`, why: 'The computer is connected but is not picking the work up. Agents may be held back by the daily limit, or they are busy.', fix: 'Look at Agents → Token usage → Held back. If nothing is held back, press Set up a computer again on the agents’ computer.' });
  if (q && q.failed_24h > 0) list.push({ id: 'failed', severity: 'amber', title: `${q.failed_24h} task${q.failed_24h === 1 ? '' : 's'} failed in the last 24 hours`, why: 'A task was tried several times and gave up.', fix: 'See the live problems below for the reason.' });
  const seen = new Set(list.map((p) => p.id));
  for (const { e, count } of groupEvents(h.events ?? [])) {
    if (e.kind === 'limit' && seen.has('limit')) continue;
    if (e.kind === 'key' && list.some((p) => p.id.startsWith('key-'))) continue;
    const k = KIND[e.kind] ?? KIND.failed;
    list.push({ id: `ev-${e.kind}-${e.at}`, severity: k.severity, title: k.title, why: k.why, fix: k.fix, detail: e.text, at: e.at, count });
  }
  return list;
}

/** The most serious thing to say in one line (for a banner), or null when all is well. */
export function headline(problems: Problem[]): Problem | null {
  return problems.find((p) => p.severity === 'red') ?? null;
}
