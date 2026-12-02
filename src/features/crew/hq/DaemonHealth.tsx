// SETTINGS, at the very top: is the daemon on the PC working? Green when all is well; otherwise a live list of what is wrong, each with why and what to do, and the
// daemon's own words in "Details" (the real error). The daemon reports every 5 minutes.
import { useDaemonHealth } from '../useCrew';
import { problemsOf, type Problem } from './daemonProblems';
import { Chip, Eyebrow, HqCard } from './ui';

const ago = (s: number) => (s < 90 ? `${s} seconds ago` : s < 5400 ? `${Math.round(s / 60)} minutes ago` : `${Math.round(s / 3600)} hours ago`);
const since = (iso: string) => ago(Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000)));

function Row({ p }: { p: Problem }) {
  return (
    <li className="rounded-xl border p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 font-bold">
        <Chip tone={p.severity === 'red' ? 'risk' : undefined}>{p.severity === 'red' ? 'Needs you' : 'Heads up'}</Chip>
        <span className="min-w-0 [overflow-wrap:anywhere]">{p.title}</span>
        {p.count && p.count > 1 ? <span className="text-xs font-normal text-muted-foreground">happened {p.count} times</span> : null}
        {p.at ? <span className="text-xs font-normal text-muted-foreground">{since(p.at)}</span> : null}
      </p>
      {p.why ? <p className="mt-1 text-muted-foreground"><b className="text-foreground">Why:</b> {p.why}</p> : null}
      {p.fix ? <p className="mt-1 text-muted-foreground"><b className="text-foreground">What to do:</b> {p.fix}</p> : null}
      {p.detail ? <details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer font-semibold">Details (the actual message)</summary><p className="mt-1 rounded bg-muted px-2 py-1 font-mono [overflow-wrap:anywhere]">{p.detail}</p></details> : null}
    </li>
  );
}

export function DaemonHealthCard() {
  const q = useDaemonHealth();
  const h = q.data;
  if (q.error) return <HqCard flat className="hq-pad"><Eyebrow>Is the agents’ computer working?</Eyebrow><p role="alert" className="mt-1 text-sm text-destructive">Could not read the daemon&rsquo;s health.</p></HqCard>;
  if (!h) return <HqCard flat className="hq-pad"><Eyebrow>Is the agents’ computer working?</Eyebrow><p className="mt-1 text-sm text-muted-foreground">Looking&hellip;</p></HqCard>;
  const problems = problemsOf(h);
  const red = problems.filter((p) => p.severity === 'red').length;
  const keys = h.agents ?? [];
  const keysOk = keys.filter((a) => a.state === 'ok').length;
  const tone = problems.length === 0 ? 'ok' : red ? 'risk' : 'warn';
  return (
    <HqCard flat className="hq-pad" aria-label="Is the agents’ computer working?">
      <div className="hq-hero">
        <div className="hq-hero-main">
          <span className="hq-hero-dot" data-tone={tone} aria-hidden />
          <div className="min-w-0">
            <Eyebrow>Is the agents’ computer working?</Eyebrow>
            {problems.length === 0 ? (
              <p className="mt-1 text-sm"><Chip tone="ok">All good</Chip> The agents’ computer{h.host ? ` (${h.host})` : ''} is connected, every agent&rsquo;s key works, and nothing has gone wrong lately.</p>
            ) : (
              <p className="mt-1 text-sm"><Chip tone={red ? 'risk' : 'warn'}>{red ? 'Needs attention' : 'Heads up'}</Chip> {problems.length === 1 ? 'One thing' : `${problems.length} things`} to look at:</p>
            )}
          </div>
        </div>
        {h.reported ? (
          <dl className="hq-facts">
            <div><dt>Last heard</dt><dd>{ago(h.seconds_ago ?? 0)}</dd></div>
            <div><dt>Agent keys</dt><dd>{keys.length ? `${keysOk} of ${keys.length} work` : 'not checked yet'}</dd></div>
            {h.commit ? <div><dt>Program</dt><dd className="font-mono">{h.commit}</dd></div> : null}
          </dl>
        ) : null}
      </div>
      {problems.length ? <ul className="mt-3 space-y-2" aria-label="Problems">{problems.map((p) => <Row key={p.id} p={p} />)}</ul> : null}
      {h.reported && keys.length ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Each agent&rsquo;s key</summary>
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Each agent's key">
            {keys.map((a) => (
              <li key={a.slug}>
                <Chip tone={a.state === 'ok' ? 'ok' : a.state === 'unknown' ? undefined : 'risk'} title={a.state}>
                  {a.name.split(' ')[0]}: {a.state === 'ok' ? 'key works' : a.state === 'rejected' ? 'key rejected' : a.state === 'missing' ? 'no key on the PC' : a.state === 'error' ? 'could not check' : 'not checked yet'}
                </Chip>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {h.reported && h.commit ? <p className="mt-2 text-xs text-muted-foreground">Agent program version {h.commit}{h.started_at ? `, running since ${new Date(h.started_at).toLocaleString()}` : ''}. It updates itself every 10 minutes and reports here every 5.</p> : null}
    </HqCard>
  );
}
