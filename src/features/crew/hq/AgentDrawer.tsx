// An agent's profile drawer: who they are, what they may do, their messages, their memory, and how their recent runs went.
// Every long text wraps (min-w-0 and overflow-wrap), so nothing is cut off at the right edge.
import { useMemo, useState } from 'react';
import { Brain, Copy, KeyRound } from 'lucide-react';
import './hqlayer.css';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AutoTextarea as Textarea } from './Composer';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CrewAgent, CrewNote } from '../crewDb';
import { ago } from '../helpers';
import { STATUS_LABEL } from '../orgChart';
import { useCrewAgents, useCrewKnowledge, useCrewMistakes, useCrewNotes, useCrewPrivate, useCrewRuns, useIssueToken, useRetireNote, useRevokeTokens } from '../useCrew';
import { useHqActions } from './actions';
import { useAgentAccess, useSelfReviews } from './hooks';
import { actionLabel, PICKUP_LABEL, pickup } from './logic';
import { PauseToggle } from '../components/PauseToggle';
import { usePausedIds } from './pause';
import { ClampedText } from '../components/ClampedText';
import { ChatThread } from './ChatThread';
import { AgentLimitBox } from './AgentLimits';
import { AgentModelBox } from './AgentModel';
import { wastedRuns } from './asks';
import { UsageChip } from './UsageView';
import { Btn, Chip, EmptyState, Eyebrow, Face, LoadingRows, Prose, StatusLine } from './ui';
import type { HqData } from './useHq';
import { useWakeQueue } from './hooks';
import { enterToSend } from '../enterToSend';
import { VoicePlayer } from './VoicePlayer';
import { WING_COLOR, agentWingState } from '../../office/world/wingGlow';

type Tab = 'overview' | 'messages' | 'memory' | 'activity';
const TABS: { key: Tab; label: string }[] = [{ key: 'overview', label: 'Overview' }, { key: 'messages', label: 'Messages' }, { key: 'memory', label: 'Memory' }, { key: 'activity', label: 'Activity' }];
const NOTE_KINDS: { key: string; label: string; teach: string }[] = [
  { key: 'rule', label: 'Rules', teach: 'a standing rule' }, { key: 'lesson', label: 'Lessons', teach: 'a lesson' }, { key: 'fact', label: 'Facts', teach: 'a fact about the company' },
  { key: 'preference', label: 'Preferences', teach: 'one of my preferences' }, { key: 'mistake', label: 'Mistakes noted', teach: 'a mistake to avoid' },
];
const SOURCE_LABEL: Record<string, string> = { proposal_outcome: 'from a decision', owner_feedback: 'from you', self_review: 'self-review', order_veto: 'from an order', ci_result: 'from a build', other: 'other' };
const human = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

/** "At the desk now": the latest work, the numbers, 14 days of runs, and what this agent is waiting on you for, with the voice and a Reply. */
function DeskNow({ agent, data, onReply }: { agent: CrewAgent; data: HqData; onReply: () => void }) {
  const runs = useCrewRuns(agent.id);
  const list = useMemo(() => runs.data ?? [], [runs.data]);
  const latest = list.find((r) => r.summary) ?? list[0];
  const ok = list.filter((r) => r.ok).length;
  const failed = list.filter((r) => r.ok === false).length;
  const days = useMemo(() => {
    const now = Date.now();
    const out = new Array<number>(14).fill(0);
    for (const r of list) { const d = Math.floor((now - new Date(r.started_at).getTime()) / 86_400_000); if (d >= 0 && d < 14) out[13 - d]++; }
    return out;
  }, [list]);
  const peak = Math.max(1, ...days);
  const waiting = useMemo(() => data.messages.filter((m) => m.from_agent === agent.id && m.to_owner).sort((a, b) => b.created_at.localeCompare(a.created_at))[0], [data.messages, agent.id]);
  const first = agent.name.split(' ')[0];
  return (
    <div className="hq-desk space-y-4">
      <section>
        <p className="hq-desk-eyebrow">At the desk now</p>
        <p className="hq-desk-now">{latest?.summary ? latest.summary.slice(0, 160) : agent.status === 'offline' ? 'Away.' : 'Standing by.'}</p>
      </section>
      <section className="hq-desk-stats" aria-label="Numbers">
        <div><b>{list.length}</b><span>Runs</span></div>
        <div><b>{ok}</b><span>Ok</span></div>
        <div><b>{failed}</b><span>Failed</span></div>
        <div><b>{latest ? ago(latest.started_at).replace(' ago', '') : '–'}</b><span>Last run</span></div>
      </section>
      <section>
        <p className="hq-desk-eyebrow">14 days of runs</p>
        <div className="hq-desk-bars" role="img" aria-label={`Runs per day for 14 days, most ${peak}`}>{days.map((n, i) => <i key={i} style={{ height: `${Math.max(6, (n / peak) * 100)}%` }} />)}</div>
      </section>
      {waiting ? (
        <section className="hq-desk-wait">
          <p className="hq-desk-eyebrow">Waiting on you · {ago(waiting.created_at).replace(' ago', '')}</p>
          <p className="hq-desk-msg">{waiting.body.replace(/[*_`#>]/g, '').slice(0, 220)}</p>
          <div className="hq-desk-act"><VoicePlayer id={waiting.id} text={waiting.body} slug={agent.slug} name={agent.name} variant="compact" /><button type="button" className="hql-reply hql-focus" onClick={onReply}>Reply to {first}</button></div>
        </section>
      ) : null}
    </div>
  );
}

function Overview({ agent }: { agent: CrewAgent }) {
  const recentRuns = useCrewRuns(agent.id);
  const waste = wastedRuns(recentRuns.data ?? [])[0];
  const priv = useCrewPrivate();
  const access = useAgentAccess();
  const agents = useCrewAgents();
  const { toast } = useToast();
  const issue = useIssueToken();
  const revoke = useRevokeTokens();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const p = priv.data?.find((x) => x.agent_id === agent.id);
  const a = access.data?.find((x) => x.agent_id === agent.id);
  const boss = agents.data?.find((x) => x.id === agent.reports_to);
  const reports = (agents.data ?? []).filter((x) => x.reports_to === agent.id);
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast({ title: 'Copied' }); } catch { toast({ title: 'Could not copy: select it by hand', variant: 'destructive' }); } };
  return (
    <div className="space-y-5">
      <PauseToggle agentId={agent.id} name={agent.name} />
      <section className="space-y-2">
        <Eyebrow>Role</Eyebrow>
        <p className="text-sm [overflow-wrap:anywhere]">{agent.title} · {agent.department}{agent.company && agent.company !== 'All' ? ` · ${agent.company}` : ''}</p>
        {p?.persona ? <Prose text={p.persona} lines={5} /> : priv.isLoading ? <LoadingRows rows={1} /> : null}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">Reports to {boss ? <Chip>{boss.name.split(' ')[0]}</Chip> : <Chip tone="signal">You</Chip>}{reports.length ? <>· Leads {reports.map((r) => <Chip key={r.id}>{r.name.split(' ')[0]}</Chip>)}</> : null}</p>
      </section>
      {p ? (
        <>
        <section className="grid grid-cols-2 gap-2 text-sm">
          <AgentModelBox agentId={agent.id} name={agent.name} model={p.model} effort={p.effort ?? null} advisor={p.advisor_model} account={p.claude_account ?? null} />
          <AgentLimitBox agentId={agent.id} privateMax={p.max_runs_per_day} maxPending={p.max_pending} />
        </section>
        {waste ?<p className="rounded-xl border border-[hsl(var(--hq-warn)/0.4)] bg-[hsl(var(--hq-warn)/0.08)] p-2.5 text-xs" data-testid="waste-hint"><span className="font-bold">{waste.wasted} of the last {waste.total} runs were wasted</span> ({waste.timeouts} timed out, {waste.empty} wrote nothing). {waste.suggestion} Nothing is changed for you.</p> : null}
        </>
      ) : null}
      {p ? (
        <section className="space-y-2">
          <Eyebrow>May propose</Eyebrow>
          <ul className="flex flex-wrap gap-1.5">{p.allowed_actions.map((x) => <li key={x}><Chip tone="signal" title={x}>{actionLabel(x)}</Chip></li>)}{p.allowed_actions.length === 0 ? <li className="text-xs text-muted-foreground">Nothing: advice only.</li> : null}</ul>
          <Eyebrow className="pt-1">May read</Eyebrow>
          <ul className="flex flex-wrap gap-1.5">
            {(a?.allowed_sources ?? []).map((s) => <li key={s}><Chip>{human(s)}</Chip></li>)}
            {a && (a.allowed_read_bases.length + a.allowed_write_bases.length) > 0 ? <li><Chip>{a.allowed_read_bases.length + a.allowed_write_bases.length} record bases{a.allowed_write_bases.length ? `, ${a.allowed_write_bases.length} writable` : ''}</Chip></li> : null}
            {a && !(a.allowed_sources ?? []).length && !(a.allowed_read_bases.length + a.allowed_write_bases.length) ? <li className="text-xs text-muted-foreground">No company data beyond the brain and its own inbox.</li> : null}
            {!a && access.isLoading ? <li className="text-xs text-muted-foreground">Loading…</li> : null}
          </ul>
          <details className="pt-1 text-sm"><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">Instructions this agent follows</summary>
            <div className="mt-2 rounded-xl bg-muted/60 p-3"><ClampedText text={p.instructions} lines={6} textClassName="text-xs" /></div>
          </details>
        </section>
      ) : null}
      <section className="rounded-xl border border-dashed border-border p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold"><KeyRound className="h-3.5 w-3.5" aria-hidden />Access token for this agent&apos;s routine</p>
        <p className="mt-1 text-xs text-muted-foreground">Lets the agent&apos;s scheduled session reach the gateway: read what it may read, put proposals in your queue. Shown once. <b>The agents on your PC do not need this</b>: they use the keys from Settings &rarr; Download keys for the PC. Cancelling all tokens also switches those off.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {confirmCancel ? <p role="alert" className="w-full rounded-md bg-[hsl(var(--hq-risk)/0.12)] px-2 py-1 text-xs font-semibold text-[hsl(var(--hq-risk))]">This cancels EVERY key of {agent.name.split(' ')[0]}, including the one your PC uses to run them. They stop working on the PC until you press Download keys for the PC in Settings. Cancel them all?</p> : null}
          <Btn tone="soft" disabled={issue.isPending} onClick={() => issue.mutate({ slug: agent.slug, label: 'routine' }, { onSuccess: (t) => setToken(t), onError: (e) => toast({ title: 'No token', description: e.message, variant: 'destructive' }) })}>Make a token</Btn>
          <Btn disabled={revoke.isPending} onClick={() => { if (!confirmCancel) { setConfirmCancel(true); return; } setConfirmCancel(false); revoke.mutate(agent.slug, { onSuccess: (n) => { setToken(null); toast({ title: n > 0 ? `Cancelled ${n} token${n === 1 ? '' : 's'}` : 'No active tokens' }); }, onError: (e) => toast({ title: 'Not cancelled', description: e.message, variant: 'destructive' }) }); }}>{confirmCancel ? 'Yes, cancel them all' : 'Cancel all tokens'}</Btn>
          {confirmCancel ? <Btn tone="ghost" onClick={() => setConfirmCancel(false)}>No, keep them</Btn> : null}
        </div>
        {token ? <div className="mt-2 flex items-center gap-2 rounded-lg bg-muted p-2"><code className="min-w-0 flex-1 break-all text-xs">{token}</code><Btn onClick={() => void copy(token)} aria-label="Copy token"><Copy className="h-4 w-4" /></Btn></div> : null}
      </section>
    </div>
  );
}

function Messages({ agent, data, paused }: { agent: CrewAgent; data: HqData; paused: boolean }) {
  const actions = useHqActions(data.agents);
  const wakes = useWakeQueue();
  const first = agent.name.split(' ')[0];
  const thread = useMemo(() => data.messages.filter((m) => (m.from_agent === agent.id && m.to_owner) || (m.from_agent === null && m.to_agent === agent.id)).sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-200), [data.messages, agent.id]);
  const lastMine = [...thread].reverse().find((m) => m.from_agent === null);
  const p = pickup(agent, wakes.data, lastMine?.created_at ?? new Date().toISOString(), paused);
  return (
    <ChatThread agent={agent} key={agent.id} firstName={first} thread={thread} pickup={p} sending={actions.sending} placeholder={`Tell ${first} what to do, or ask…`}
      onSend={(text, clear, files) => actions.send(agent.id, text, 'message', clear, files)}
      notice={paused ? <p className="mb-1.5 text-xs font-semibold text-[hsl(var(--hq-warn))]" role="status">{PICKUP_LABEL.paused}</p> : null} />
  );
}

function NoteRow({ n, onRetire }: { n: CrewNote; onRetire: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <li className="flex items-start gap-2 rounded-xl bg-muted/60 p-2.5 text-sm">
      <div className="min-w-0 flex-1"><ClampedText text={n.body} lines={5} /><p className="mt-1 text-[11px] text-muted-foreground">{SOURCE_LABEL[n.source] ?? n.source} · {ago(n.created_at)} · confidence {n.confidence}/5</p></div>
      {sure ? <span className="flex shrink-0 gap-1"><Btn tone="danger" className="min-h-8 px-2 py-1 text-xs" onClick={onRetire}>Retire</Btn><Btn className="min-h-8 px-2 py-1 text-xs" onClick={() => setSure(false)}>Keep</Btn></span>
        : <Btn className="min-h-8 shrink-0 px-2 py-1 text-xs" onClick={() => setSure(true)} aria-label="Retire this note">Retire</Btn>}
    </li>
  );
}

function Memory({ agent, data }: { agent: CrewAgent; data: HqData }) {
  const notes = useCrewNotes(agent.id);
  const brain = useCrewKnowledge();
  const reviews = useSelfReviews();
  const retire = useRetireNote();
  const actions = useHqActions(data.agents);
  const { toast } = useToast();
  const [kind, setKind] = useState('rule');
  const [text, setText] = useState('');
  const first = agent.name.split(' ')[0];
  const grouped = NOTE_KINDS.map((k) => ({ ...k, list: (notes.data ?? []).filter((n) => n.kind === k.key) })).filter((g) => g.list.length);
  const lastReview = (reviews.data ?? []).find((r) => r.agent_id === agent.id);
  const teach = () => {
    const k = NOTE_KINDS.find((x) => x.key === kind)!;
    actions.send(agent.id, `Please remember this as ${k.teach} and write it into your notes: ${text.trim()}`, 'note', () => setText(''));
  };
  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Brain className="h-4 w-4" aria-hidden />Last self-review: {lastReview ? <Chip tone="ok">{ago(lastReview.fired_at ?? lastReview.created_at)}</Chip> : <Chip>none on record</Chip>}</p>
      {notes.isLoading ? <LoadingRows rows={2} /> : null}
      {notes.error ? <p role="alert" className="text-sm text-[hsl(var(--hq-risk))]">{notes.error.message}</p> : null}
      {!notes.isLoading && grouped.length === 0 ? <EmptyState title={`${first} has not written anything down yet`}>They record a lesson after a rejection, a challenge or a failure, and after their weekly self-review.</EmptyState> : null}
      {grouped.map((g) => (
        <section key={g.key} className="space-y-2"><Eyebrow>{g.label} ({g.list.length})</Eyebrow>
          <ul className="space-y-1.5">{g.list.slice(0, 20).map((n) => <NoteRow key={n.id} n={n} onRetire={() => retire.mutate(n.id, { onSuccess: () => toast({ title: 'Note retired', description: `${first} no longer reads it.` }), onError: (e) => toast({ title: 'Not retired', description: e.message, variant: 'destructive' }) })} />)}</ul>
        </section>
      ))}
      <section className="rounded-2xl border border-border p-3">
        <Eyebrow>Teach {first} something</Eyebrow>
        <p className="mt-1 text-xs text-muted-foreground">Sent to {first} as a message asking them to write it into their notes; it shows above once they have.</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="What kind of note" className="h-10 rounded-lg border border-input bg-background px-2 text-sm">{NOTE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label.replace(/s$/, '').replace('Mistakes noted', 'Mistake')}</option>)}</select>
          <Textarea aria-label={`A note for ${first}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder="For example: payroll runs on the 25th, not the 28th" className="min-h-10 flex-1 bg-background" onKeyDown={enterToSend(teach, text.trim().length >= 3 && !actions.sending)} />
          <Btn tone="go" disabled={text.trim().length < 3 || actions.sending} onClick={teach}>Send</Btn>
        </div>
      </section>
      <section className="space-y-2"><Eyebrow>Company brain: what {first} reads first</Eyebrow>
        {brain.isLoading ? <LoadingRows rows={1} /> : (brain.data ?? []).length === 0 ? <p className="text-xs text-muted-foreground">The brain is empty.</p> : (
          <ul className="flex flex-wrap gap-1.5">{(brain.data ?? []).map((k) => <li key={k.topic}><Chip title={`Updated ${ago(k.updated_at)}`}>{k.topic}</Chip></li>)}</ul>
        )}
      </section>
    </div>
  );
}

function Activity({ agent }: { agent: CrewAgent }) {
  const runs = useCrewRuns(agent.id);
  const mistakes = useCrewMistakes(agent.id);
  return (
    <div className="space-y-5">
      <section className="space-y-2"><Eyebrow>Recent runs</Eyebrow>
        {runs.isLoading ? <LoadingRows rows={2} /> : (runs.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">It has not run yet.</p> : (
          <ol className="relative space-y-3 border-l border-border pl-4">
            {(runs.data ?? []).map((r) => (
              <li key={r.id} className="relative">
                <span className="hq-dot absolute -left-[21px] top-1.5" data-tone={r.ok === false ? 'risk' : r.ok ? 'ok' : 'signal'} aria-hidden />
                <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Chip tone={r.ok === false ? 'risk' : r.ok ? 'ok' : 'signal'}>{r.ok === false ? 'failed' : r.ok ? 'ok' : 'open'}</Chip>{r.kind} · {ago(r.started_at)}</p>
                {r.summary ? <ClampedText text={r.summary} lines={5} className="mt-1" textClassName="text-sm" /> : null}
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="space-y-2"><Eyebrow>Mistakes logged ({mistakes.data?.length ?? 0})</Eyebrow>
        {mistakes.isLoading ? <LoadingRows rows={1} /> : (mistakes.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">None logged.</p> : (
          <ul className="space-y-1.5">{(mistakes.data ?? []).map((m) => <li key={m.id} className="rounded-xl bg-[hsl(var(--hq-warn)/0.1)] p-2.5 text-sm"><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.note}</p><p className="mt-1 text-[11px] text-muted-foreground">{m.kind} · {ago(m.created_at)}</p></li>)}</ul>
        )}
      </section>
    </div>
  );
}

export function AgentDrawer({ agentId, data, onClose, initialTab = 'overview' }: { agentId: string | null; data: HqData; onClose: () => void; initialTab?: Tab }) {
  const agent = agentId ? data.byId.get(agentId) : undefined;
  const pausedIds = usePausedIds();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [forId, setForId] = useState<string | null>(null);
  if (agentId !== forId) { setForId(agentId); setTab(initialTab); }   // a new agent opens on the first tab
  const paused = !!agent && pausedIds.has(agent.id);
  return (
    <Sheet open={!!agent} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side="right" overlayClassName="bg-transparent backdrop-blur-none" className="crew-hq hq-lb hq-cc flex h-[100dvh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        {agent ? (
          <>
            <SheetHeader className="space-y-3 border-b border-border p-5 text-left">
              <p className="hq-desk-eyebrow">Selected · Reports to {data.byId.get(agent.reports_to ?? '')?.name ?? 'you'}</p>
              <div className="flex items-center gap-4 pr-8">
                <span className="hq-desk-ring" style={{ ['--c' as string]: WING_COLOR[agentWingState(agent)] }}><Face agent={agent} size={56} paused={paused} /></span>
                <div className="min-w-0 flex-1">
                  <SheetTitle className="text-xl [overflow-wrap:anywhere]">{agent.name}</SheetTitle>
                  <SheetDescription className="[overflow-wrap:anywhere]">{agent.title}</SheetDescription>
                  <StatusLine agent={agent} paused={paused} />
                  <p className="mt-1"><UsageChip agentId={agent.id} /></p>
                </div>
              </div>
              {paused ? <Chip tone="warn" className="self-start">Paused: never woken; messages wait until resumed</Chip> : agent.status === 'offline' ? <Chip className="self-start">{STATUS_LABEL.offline}</Chip> : null}
              <div className="-mb-1 flex gap-1 overflow-x-auto" role="tablist" aria-label="Profile sections">
                {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)} className={cn('hq-focus shrink-0 rounded-lg px-3 py-1.5 text-sm font-bold transition', tab === t.key ? 'bg-[hsl(var(--hq-signal)/0.13)] text-[hsl(var(--hq-signal-ink))]' : 'text-muted-foreground hover:bg-muted')}>{t.label}</button>)}
              </div>
            </SheetHeader>
            <div className={cn('min-h-0 min-w-0 flex-1', tab === 'messages' ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overflow-x-hidden p-5')} role="tabpanel">
              {tab === 'overview' ? <><DeskNow agent={agent} data={data} onReply={() => setTab('messages')} /><div className="mt-5"><Overview agent={agent} /></div></> : null}
              {tab === 'messages' ? <Messages agent={agent} data={data} paused={paused} /> : null}
              {tab === 'memory' ? <Memory agent={agent} data={data} /> : null}
              {tab === 'activity' ? <Activity agent={agent} /> : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
