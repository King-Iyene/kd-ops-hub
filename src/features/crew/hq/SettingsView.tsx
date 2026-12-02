// SETTINGS: the existing Cliq, office-viewer and daemon-key cards, plus a read-only look at what each agent is standing-permitted to do.
import { Eye, KeyRound, MessageSquare, Monitor, ShieldCheck } from 'lucide-react';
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
    <div className="space-y-[var(--hq-gap)]">
      <HqCard flat className="hq-pad">
        <Eyebrow>Standing permissions</Eyebrow>
        <p className="mt-1 text-sm text-muted-foreground">What each agent may propose, always for you to approve. Nothing here lets an agent change anything on its own.</p>
      </HqCard>
      {priv.isLoading ? <LoadingRows rows={2} /> : null}
      {priv.error ? <ErrorState message={priv.error.message} onRetry={() => void priv.refetch()} /> : null}
      <ul className="grid gap-[var(--hq-gap)] md:grid-cols-2">
        {data.agents.map((a) => {
          const p = priv.data?.find((x) => x.agent_id === a.id);
          return (
            <li key={a.id} className="min-w-0">
              <HqCard flat className="hq-pad h-full">
                <div className="flex items-center gap-3">
                  <Face agent={a} size={32} paused={paused.has(a.id)} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{a.name.split(' ')[0]}</span><span className="block truncate text-xs text-muted-foreground">{a.title}</span></span>
                  {p ? <span className="hq-meta shrink-0 text-right">{p.max_runs_per_day === null ? 'No run limit' : `${p.max_runs_per_day} runs a day`}<br />up to {p.max_pending} waiting</span> : null}
                </div>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {(p?.allowed_actions ?? []).map((x) => <li key={x}><Chip tone="signal" title={x}>{actionLabel(x)}</Chip></li>)}
                  {p && p.allowed_actions.length === 0 ? <li className="text-xs text-muted-foreground">Can only read and message: no proposals allowed.</li> : null}
                </ul>
              </HqCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export type SettingsSub = 'computer' | 'account' | 'cliq' | 'office' | 'permissions';
export const SETTINGS_SUBS: SettingsSub[] = ['computer', 'account', 'cliq', 'office', 'permissions'];
const MENU: { key: SettingsSub; label: string; hint: string; icon: typeof Monitor }[] = [
  { key: 'computer', label: 'The agents’ computer', hint: 'Is it working, and set up a computer with one button.', icon: Monitor },
  { key: 'account', label: 'Claude account', hint: 'Which Claude account the agents run on. Switch it here; sign in again if a login expires.', icon: KeyRound },
  { key: 'cliq', label: 'Cliq', hint: 'Where the team follow-ups are posted.', icon: MessageSquare },
  { key: 'office', label: 'Who sees the office', hint: 'Who may look in on the office and talk to the agents.', icon: Eye },
  { key: 'permissions', label: 'What agents may do', hint: 'What each agent may propose. Everything is for you to approve.', icon: ShieldCheck },
];

function Panel({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="hq-stack hq-rise">
      <div>
        <h2 className="hq-h2">{title}</h2>
        <p className="hq-meta mt-0.5 text-sm">{hint}</p>
      </div>
      {children}
    </section>
  );
}

export function SettingsView({ data, sub, onSub }: { data: HqData; sub: SettingsSub; onSub: (s: SettingsSub) => void }) {
  const cur = MENU.find((m) => m.key === sub) ?? MENU[0];
  return (
    <div className="hq-stack">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="settings-section" className="hq-eyebrow">Section</label>
        <div className="hq-select-wrap">
          <cur.icon className="h-4 w-4" aria-hidden />
          <select id="settings-section" value={cur.key} onChange={(e) => onSub(e.target.value as SettingsSub)} className="hq-select hq-focus" aria-label="Settings section">
            {MENU.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
          </select>
        </div>
      </div>
      <div className="min-w-0">
        <Panel title={cur.label} hint={cur.hint}>
          {cur.key === 'computer' ? (
            <>
              <DaemonHealthCard />
              <div className="grid gap-[var(--hq-gap)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                <HqCard flat className="hq-pad">
                  <Eyebrow>Set up a computer</Eyebrow>
                  <h3 className="mt-1 text-base font-semibold">Three steps, nothing to type</h3>
                  <ol className="hq-steps mt-3">
                    <li><span>1</span><div><b>Download the file</b><p>One button makes it for you.</p></div></li>
                    <li><span>2</span><div><b>Open it on the computer that should run the agents</b><p>It installs everything and starts them.</p></div></li>
                    <li><span>3</span><div><b>Wait a minute</b><p>The status above turns to All good.</p></div></li>
                  </ol>
                  <div className="mt-4"><SetupDownload /></div>
                </HqCard>
                <div className="space-y-[var(--hq-gap)] min-w-0">
                  <details className="hq-fold">
                    <summary>Step-by-step help with pictures of what you will see</summary>
                    <div className="mt-3"><DaemonSetupGuide /></div>
                  </details>
                  <details className="hq-fold">
                    <summary>Advanced: only the keys file</summary>
                    <p className="mt-2 text-xs text-muted-foreground">For a computer that already has the agents set up the older way. Most people never need this.</p>
                    <div className="hq-embed mt-2"><DaemonKeys /></div>
                  </details>
                </div>
              </div>
            </>
          ) : null}
          {cur.key === 'account' ? <ClaudeAccountsCard /> : null}
          {cur.key === 'cliq' ? <div className="hq-embed"><CliqHub /></div> : null}
          {cur.key === 'office' ? <div className="hq-embed"><OfficeViewers /></div> : null}
          {cur.key === 'permissions' ? <StandingPermissions data={data} /> : null}
        </Panel>
      </div>
    </div>
  );
}
