// Turns what the daemon reports (and what the database knows about the queue) into a short list of PLAIN problems, each with why it happens and what to do.
// Red = the agents are stopped or at risk. Amber = something to know, nothing is stopped. An empty list means all is well.
import type { DaemonEvent, DaemonHealth } from '../useCrew';

export type Severity = 'red' | 'amber';
export interface Problem { id: string; severity: Severity; title: string; why: string; fix: string; detail?: string; at?: string; count?: number }

const NOT_CONNECTED_AFTER_S = 600;   // no report for 10 minutes

const KIND: Record<string, { severity: Severity; title: string; why: string; fix: string }> = {
  login: { severity: 'red', title: 'Claude is not signed in on the PC', why: 'The Claude login on the PC expired or was signed out.', fix: 'On the PC, open Crew HQ → Agents → Token usage → Claude accounts and press Sign in again (or, for the normal login, type claude in a PowerShell window and sign in).' },
  busy: { severity: 'amber', title: 'Claude was overloaded for a moment', why: 'Claude’s servers were busy. This passes by itself.', fix: 'Nothing to do. The next task tries again.' },
  network: { severity: 'amber', title: 'The PC could not reach the internet or the system', why: 'The connection dropped, or a firewall or VPN is in the way.', fix: 'Check the PC’s internet. If it keeps happening, turn off any VPN or proxy on that PC.' },
  timeout: { severity: 'amber', title: 'A task took too long and was stopped', why: 'The agent worked longer than the time limit (10 minutes by default).', fix: 'Ask the agent for a smaller piece, or raise TASK_TIMEOUT_SECONDS in crew-daemon.env.' },
  connector: { severity: 'red', title: 'An agent could not use Drive, Zoho or another connector', why: 'The Claude account the agents run on does not have that connector turned on. Each Claude account has its own connectors.', fix: 'Sign in to that account on claude.ai and connect the same connectors (Google Drive, Zoho) there, or switch back to the account that has them.' },
  missing: { severity: 'red', title: 'Claude Code is not installed on the PC (or not found)', why: 'The daemon could not start the claude program.', fix: 'Install Claude Code on the PC, then type claude --version in PowerShell to check it works. Restart the PC if it still is not found.' },
  disk: { severity: 'red', title: 'The PC’s disk is full', why: 'There is no space left to work in.', fix: 'Free up space on the PC (empty the Recycle Bin, delete old downloads), then the agents continue.' },
  update: { severity: 'amber', title: 'The daemon could not update itself', why: 'Git could not fetch or merge the newest code (no internet, no git, or a file was changed on the PC).', fix: 'Double-click update-crew-daemon.cmd in the daemon folder. If it shows a message about local changes, send that message to Claude.' },
  sync: { severity: 'amber', title: 'The daemon could not sync the Claude accounts', why: 'A request to the system failed.', fix: 'Usually temporary. If it stays, restart the daemon (see Problems you may meet, below).' },
  key: { severity: 'red', title: 'A key is rejected', why: 'An agent’s key was cancelled.', fix: 'Press Download keys for the PC (further down this page) and put the file in the daemon folder.' },
  failed: { severity: 'amber', title: 'A task failed', why: 'An agent’s session ended with an error.', fix: 'Read the detail below. If the same one keeps coming back, send it to Claude.' },
  info: { severity: 'amber', title: 'Note from the daemon', why: '', fix: '' },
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
    list.push({ id: 'none', severity: 'red', title: 'No PC has connected yet', why: 'The daemon has never reported in.', fix: 'Set a PC up with the steps below.' });
    return list;
  }
  const off = (h.seconds_ago ?? 0) > NOT_CONNECTED_AFTER_S;
  if (off) {
    list.push({ id: 'off', severity: 'red', title: 'The PC is not connected', why: `No report for ${Math.round((h.seconds_ago ?? 0) / 60)} minutes: the PC is off or asleep, or the daemon stopped.`, fix: 'Wake or switch on the PC. If it is on, restart the daemon (see Problems you may meet, below).' });
  }
  if (h.limit) {
    const resets = h.limit.resets_at ? new Date(h.limit.resets_at).getTime() : null;
    const when = resets ? (resets > now ? `It resets at ${new Date(resets).toLocaleString()}.` : 'It should have reset: the next task will tell.') : 'Claude did not say when it resets.';
    list.push({ id: 'limit', severity: 'red', title: 'Your Claude plan limit is reached', why: `The agents are stopped until it resets. ${when}`, fix: 'Wait for the reset, or switch the agents to another Claude account in Agents → Token usage → Account the agents use. Do not keep sending messages: they queue up and run later.', detail: h.limit.text, at: h.limit.at });
  }
  if (!off) {
    for (const a of h.agents ?? []) {
      if (a.state === 'rejected') list.push({ id: `key-${a.slug}`, severity: 'red', title: `${a.name.split(' ')[0]}’s key is rejected`, why: `${a.name.split(' ')[0]} cannot run on the PC: their key was cancelled.`, fix: 'Press Download keys for the PC (further down this page) and move the file into the daemon folder. It is picked up within half a minute: no restart.' });
      else if (a.state === 'missing') list.push({ id: `nokey-${a.slug}`, severity: 'red', title: `${a.name.split(' ')[0]} has no key on the PC`, why: `The keys file on the PC has no key for ${a.name.split(' ')[0]}, so they never run.`, fix: 'Press Download keys for the PC (further down this page) and replace the file in the daemon folder.' });
    }
  }
  if ((h.pcs?.length ?? 0) > 1) list.push({ id: 'two-pcs', severity: 'red', title: 'The daemon is running on two PCs', why: `Both ${h.pcs?.join(' and ')} are reporting, so they would pick up the same work.`, fix: 'Switch the old PC off with the lines in Moving to a new PC, below.' });
  const q = h.queue;
  if (q && !off && q.waiting > 0 && q.oldest_minutes >= 15 && !h.limit) list.push({ id: 'stuck', severity: 'amber', title: `${q.waiting} task${q.waiting === 1 ? ' is' : 's are'} waiting, the oldest for ${q.oldest_minutes} minutes`, why: 'The PC is connected but is not picking the work up. Agents may be held back by the daily limit, or the daemon is busy.', fix: 'Look at Agents → Token usage → Held back. If nothing is held back, restart the daemon.' });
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
