// SETTINGS: the existing Cliq, office-viewer and daemon-key cards, plus a read-only look at what each agent is standing-permitted to do.
import { useCrewPrivate } from '../useCrew';
import { CliqHub } from '../components/CliqHub';
import { DaemonKeys } from '../components/DaemonKeys';
import { SetupDownload } from './SetupDownload';
import { OfficeViewers } from '../components/OfficeViewers';
import { ClaudeAccountsCard } from './ClaudeAccounts';
import { DaemonHealthCard } from './DaemonHealth';
import { DaemonSetupGuide } from './DaemonSetupGuide';
import { actionLabel } from './logic';
import { usePausedIds } from './pause';
import { Chip, ErrorState, Eyebrow, Face, HqCard, LoadingRows } from './ui';
import type { HqData } from './useHq';

function StandingPermissions({ data }: { data: HqData }) {
  const priv = useCrewPrivate();
  const paused = usePausedIds();
  return (
    <HqCard flat className="hq-pad">
      <Eyebrow>Standing permissions</Eyebrow>
      <p className="mt-1 text-sm text-muted-foreground">What each agent may propose, always for you to approve. Nothing here lets an agent change anything on its own.</p>
      {priv.isLoading ? <div className="mt-3"><LoadingRows rows={2} /></div> : null}
      {priv.error ? <div className="mt-3"><ErrorState message={priv.error.message} onRetry={() => void priv.refetch()} /></div> : null}
      <ul className="mt-3 divide-y divide-border">
        {data.agents.map((a) => {
          const p = priv.data?.find((x) => x.agent_id === a.id);
          return (
            <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
              <div className="flex w-48 shrink-0 items-center gap-2"><Face agent={a} size={28} paused={paused.has(a.id)} /><span className="min-w-0"><span className="block truncate text-sm font-bold">{a.name.split(' ')[0]}</span><span className="block truncate text-[11px] text-muted-foreground">{a.title}</span></span></div>
              <div className="min-w-0 flex-1">
                <ul className="flex flex-wrap gap-1.5">{(p?.allowed_actions ?? []).map((x) => <li key={x}><Chip tone="signal" title={x}>{actionLabel(x)}</Chip></li>)}{p && p.allowed_actions.length === 0 ? <li className="text-xs text-muted-foreground">Advice only</li> : null}</ul>
                {p ? <p className="mt-1 text-[11px] text-muted-foreground">{p.max_runs_per_day === null ? 'No run limit' : `${p.max_runs_per_day} runs a day`} · up to {p.max_pending} proposals waiting</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </HqCard>
  );
}

const SECTIONS: { id: string; label: string }[] = [
  { id: 'settings-pc', label: 'The agents’ computer' },
  { id: 'settings-account', label: 'Claude account' },
  { id: 'settings-cliq', label: 'Cliq' },
  { id: 'settings-office', label: 'Who sees the office' },
  { id: 'settings-permissions', label: 'What agents may do' },
];

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="hq-stack scroll-mt-4">
      <div>
        <h2 id={`${id}-h`} className="text-base font-bold">{title}</h2>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

export function SettingsView({ data }: { data: HqData }) {
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="hq-stack hq-glass">
      <nav aria-label="Jump to a section" className="flex flex-wrap gap-1.5">
        {SECTIONS.map((x) => <button key={x.id} type="button" onClick={() => jump(x.id)} className="hq-focus rounded-full border px-3 py-1 text-xs font-semibold hover:bg-muted">{x.label}</button>)}
      </nav>

      <Section id="settings-pc" title="The agents’ computer" hint="Is it working, and set up a computer with one button.">
        <DaemonHealthCard />
        <HqCard flat className="hq-pad">
          <Eyebrow>Set up</Eyebrow>
          <h3 className="mt-1 text-base font-bold">Put the agents on a computer</h3>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">One button makes one file. Open the file on the computer that should run the agents. It installs everything and starts them. You type nothing.</p>
          <SetupDownload />
        </HqCard>
        <DaemonSetupGuide />
        <details className="rounded-2xl border bg-card/40 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">Advanced: only the keys file</summary>
          <p className="mt-2 text-xs text-muted-foreground">For a computer that already has the agents set up the older way. Most people never need this.</p>
          <div className="hq-embed mt-2"><DaemonKeys /></div>
        </details>
      </Section>

      <Section id="settings-account" title="Claude account" hint="Which Claude account the agents run on. Switch with the dropdown; sign in again if a login expires.">
        <ClaudeAccountsCard />
      </Section>

      <div className="grid gap-[var(--hq-gap)] xl:grid-cols-2">
        <Section id="settings-cliq" title="Cliq" hint="Where the team follow-ups are posted.">
          <div className="hq-embed"><CliqHub /></div>
        </Section>
        <Section id="settings-office" title="Who sees the office" hint="Who may look in on the office and talk to the agents.">
          <div className="hq-embed"><OfficeViewers /></div>
        </Section>
      </div>

      <Section id="settings-permissions" title="What agents may do" hint="What each agent may propose. Everything is for you to approve.">
        <StandingPermissions data={data} />
      </Section>
    </div>
  );
}
