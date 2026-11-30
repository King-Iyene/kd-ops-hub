// SETTINGS, at the very top: is the daemon on the PC working, and does every agent's key work? Green means all is well. A problem is named, with the fix, so it is seen
// here instead of found out from an agent's message. The daemon reports every 5 minutes.
import { useDaemonHealth } from '../useCrew';
import { Chip, Eyebrow, HqCard } from './ui';

const stale = (s: number) => s > 600;   // no report for 10 minutes: the PC is off, asleep, or the daemon stopped
const ago = (s: number) => (s < 90 ? `${s} seconds ago` : s < 5400 ? `${Math.round(s / 60)} minutes ago` : `${Math.round(s / 3600)} hours ago`);

export function DaemonHealthCard() {
  const q = useDaemonHealth();
  const h = q.data;
  if (q.error) return <HqCard flat className="hq-pad"><Eyebrow>Is the PC working?</Eyebrow><p role="alert" className="mt-1 text-sm text-destructive">Could not read the daemon&rsquo;s health.</p></HqCard>;
  if (!h) return <HqCard flat className="hq-pad"><Eyebrow>Is the PC working?</Eyebrow><p className="mt-1 text-sm text-muted-foreground">Looking&hellip;</p></HqCard>;
  const bad = (h.agents ?? []).filter((a) => a.state === 'rejected' || a.state === 'missing');
  const off = !h.reported || stale(h.seconds_ago ?? 0);
  const tone = off || bad.length ? 'risk' : 'signal';
  return (
    <HqCard flat className="hq-pad" aria-label="Is the PC working?">
      <Eyebrow>Is the PC working?</Eyebrow>
      {!h.reported ? (
        <p className="mt-1 text-sm"><Chip tone="risk">Not connected</Chip> No PC has connected yet. Set one up with the steps below.</p>
      ) : off ? (
        <p className="mt-1 text-sm"><Chip tone="risk">PC not connected</Chip> Last heard from {ago(h.seconds_ago ?? 0)}{h.host ? ` (${h.host})` : ''}. The PC is probably off or asleep, or the daemon stopped. Wake the PC; if that does not help, see &ldquo;Problems you may meet&rdquo; below.</p>
      ) : bad.length ? (
        <p className="mt-1 text-sm"><Chip tone="risk">Needs attention</Chip> The PC is connected, but {bad.length === 1 ? 'one agent cannot run' : `${bad.length} agents cannot run`}.</p>
      ) : (
        <p className="mt-1 text-sm"><Chip tone={tone}>All good</Chip> The PC{h.host ? ` ${h.host}` : ''} is connected (heard from {ago(h.seconds_ago ?? 0)}) and every agent&rsquo;s key works.</p>
      )}
      {h.reported && !off ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Each agent's key">
          {(h.agents ?? []).map((a) => (
            <li key={a.slug}>
              <Chip tone={a.state === 'ok' ? 'signal' : a.state === 'unknown' ? undefined : 'risk'} title={a.state}>
                {a.name.split(' ')[0]}: {a.state === 'ok' ? 'key works' : a.state === 'rejected' ? 'key rejected' : a.state === 'missing' ? 'no key on the PC' : a.state === 'error' ? 'could not check' : 'not checked yet'}
              </Chip>
            </li>
          ))}
        </ul>
      ) : null}
      {bad.length && !off ? (
        <p className="mt-2 rounded-md bg-[hsl(var(--hq-risk)/0.12)] px-2 py-1 text-xs font-semibold text-[hsl(var(--hq-risk))]" role="alert">
          Fix: press <b>Download keys for the PC</b> (further down this page), move the file into the daemon folder on the PC, replacing the old one. The PC picks it up within half a minute and this turns green. No restart.
        </p>
      ) : null}
      {h.reported && !off && h.commit ? <p className="mt-2 text-xs text-muted-foreground">Daemon version {h.commit}. It updates itself every 10 minutes.</p> : null}
    </HqCard>
  );
}
