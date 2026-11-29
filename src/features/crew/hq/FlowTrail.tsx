// The flow of a request, drawn as a short vertical trail: face -> face, what was said in one line, what became of it, and when.
// Vertical on purpose: it reads the same on a phone and a desktop. Opened on demand ("See the flow"), so nothing is fetched until it is wanted.
import { useMemo, useState } from 'react';
import { ClampedText } from '../components/ClampedText';
import { ArrowRight, GitBranch } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { useCrewChannel } from '../useCrew';
import { ago } from '../helpers';
import { buildFlow, flowContaining, ownerRequests, OWNER, rootForReceipt, STEP_WORD, WAKE_WORD, type Flow, type FlowMessage, type FlowStep } from './flow';
import { useFlowWakes } from './queries';
import { Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, LoadingRows } from './ui';
import type { HqData } from './useHq';

const nameOf = (id: string, byId: Map<string, CrewAgent>) => (id === OWNER ? 'You' : id === 'team' ? 'The team' : byId.get(id)?.name.split(' ')[0] ?? 'Someone');

function Person({ id, byId }: { id: string; byId: Map<string, CrewAgent> }) {
  const a = byId.get(id);
  if (a) return <Face agent={a} size={28} />;
  return <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--hq-signal)/0.15)] text-[10px] font-black text-[hsl(var(--hq-signal-ink))]" aria-hidden>{id === OWNER ? 'You' : 'All'}</span>;
}

const STEP_TONE = { asked: 'neutral', answered: 'ok', handed: 'meet', woken: 'warn' } as const;

function Step({ s, last, byId }: { s: FlowStep; last: boolean; byId: Map<string, CrewAgent> }) {
  const from = nameOf(s.from, byId), to = nameOf(s.to, byId);
  const state = s.wake ? WAKE_WORD[s.wake] : s.kind === 'asked' && s.answered ? 'answered back' : null;
  return (
    <li className="relative flex gap-3 pb-3 last:pb-0">
      {!last ? <span className="absolute bottom-0 left-[13px] top-8 w-px bg-border" aria-hidden /> : null}
      <div className="flex shrink-0 flex-col items-center"><Person id={s.from} byId={byId} /></div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          <span className="font-bold">{from}</span>
          <span className="sr-only">{STEP_WORD[s.kind]}</span>
          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <span className="inline-flex items-center gap-1.5 font-bold"><Person id={s.to} byId={byId} />{to}</span>
          <Chip tone={STEP_TONE[s.kind]}>{s.kind}</Chip>
          {state ? <Chip tone={s.wake === 'failed' ? 'risk' : s.wake === 'queued' ? 'warn' : 'neutral'}>{state}</Chip> : null}
          <span className="text-xs text-muted-foreground">{ago(s.at)}</span>
        </p>
        {s.text ? <ClampedText text={s.text} lines={3} className="mt-0.5" textClassName="text-xs text-muted-foreground" /> : null}
      </div>
    </li>
  );
}

/** The trail itself. `flow` is what buildFlow made. */
export function FlowTrail({ flow, byId, className }: { flow: Flow; byId: Map<string, CrewAgent>; className?: string }) {
  const chain = flow.participants.map((id) => nameOf(id, byId)).join(' → ');
  return (
    <div className={className}>
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{chain}{flow.reachedOwner ? ' · back to you' : flow.waiting ? ' · still going' : ''}</p>
      <ol className="space-y-0" aria-label={`Flow: ${chain}`}>
        {flow.steps.map((s, i) => <Step key={s.id} s={s} last={i === flow.steps.length - 1} byId={byId} />)}
      </ol>
    </div>
  );
}

/** The data a trail needs: every message in the team channel and the recent wakes. Only fetched while a trail is on screen. */
function useFlowData(enabled: boolean) {
  const channel = useCrewChannel();
  const wakes = useFlowWakes(enabled);
  // the trail still works without the wake queue (the owner may not read it): it then shows messages only
  const messages = useMemo(() => (channel.data ?? []) as FlowMessage[], [channel.data]);
  return { messages, wakes: wakes.data ?? [], loading: channel.isLoading, error: channel.error, refetch: channel.refetch };
}

function Toggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className="hq-focus inline-flex items-center gap-1.5 rounded text-xs font-semibold text-[hsl(var(--hq-signal-ink))] hover:underline">
      <GitBranch className="h-3.5 w-3.5" aria-hidden />{open ? 'Hide the flow' : 'See the flow'}
    </button>
  );
}

function Loaded({ pick, byId }: { pick: (messages: FlowMessage[], wakes: ReturnType<typeof useFlowData>['wakes']) => Flow | null; byId: Map<string, CrewAgent> }) {
  const d = useFlowData(true);
  const flow = useMemo(() => pick(d.messages, d.wakes), [pick, d.messages, d.wakes]);
  if (d.loading) return <LoadingRows rows={1} label="Loading the flow" />;
  if (d.error) return <ErrorState message={d.error.message} onRetry={() => void d.refetch()} />;
  if (!flow) return <p className="text-xs text-muted-foreground">No one else has been asked yet.</p>;
  return <FlowTrail flow={flow} byId={byId} className="rounded-xl bg-muted/50 p-3" />;
}

/** Under a "Sent: X is on it" receipt: the trail of what the owner just sent. Until the message shows up in the channel, only the first step is known. */
export function ReceiptFlow({ agentId, sentAt, text, byId }: { agentId: string; sentAt: string; text: string; byId: Map<string, CrewAgent> }) {
  const [open, setOpen] = useState(false);
  const pick = useMemo(() => (messages: FlowMessage[], wakes: ReturnType<typeof useFlowData>['wakes']): Flow | null => {
    const root: FlowMessage = rootForReceipt(messages, agentId, sentAt) ?? { id: `receipt-${agentId}-${sentAt}`, from_agent: null, to_agent: agentId, to_owner: false, kind: 'message', body: text, created_at: sentAt };
    return buildFlow(root, messages, wakes);
  }, [agentId, sentAt, text]);
  return <div className="mt-2"><Toggle open={open} onToggle={() => setOpen(!open)} />{open ? <div className="mt-2"><Loaded pick={pick} byId={byId} /></div> : null}</div>;
}

/** Under a message card (an agent's question or report to the owner): who was asked along the way. */
export function MessageFlow({ message, byId }: { message: CrewMessage; byId: Map<string, CrewAgent> }) {
  const [open, setOpen] = useState(false);
  const pick = useMemo(() => (messages: FlowMessage[], wakes: ReturnType<typeof useFlowData>['wakes']): Flow | null => flowContaining(message, messages, wakes), [message]);
  return <div className="mt-3"><Toggle open={open} onToggle={() => setOpen(!open)} />{open ? <div className="mt-2"><Loaded pick={pick} byId={byId} /></div> : null}</div>;
}

/** The Flow screen: the owner's last 20 requests, each with its trail. */
export function FlowView({ data }: { data: HqData }) {
  const d = useFlowData(true);
  const roots = useMemo(() => ownerRequests(d.messages, 20), [d.messages]);
  const flows = useMemo(() => roots.map((r) => ({ root: r, flow: buildFlow(r, d.messages, d.wakes) })), [roots, d.messages, d.wakes]);
  if (d.loading || data.loading) return <LoadingRows rows={3} label="Loading the flow" />;
  if (d.error) return <ErrorState message={d.error.message} onRetry={() => void d.refetch()} />;
  if (flows.length === 0) return <EmptyState title="Nothing sent yet" icon={GitBranch}>When you write to someone, the trail shows here: who they asked, who answered, and what came back to you.</EmptyState>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Your last {flows.length} {flows.length === 1 ? 'request' : 'requests'} and how each travelled through the team.</p>
      <ul className="grid gap-3 xl:grid-cols-2">
        {flows.map(({ root, flow }) => {
          const to = root.to_agent ? data.byId.get(root.to_agent) : undefined;
          return (
            <li key={root.id}>
              <HqCard flat className={cn('h-full hq-pad')}>
                <div className="flex items-start justify-between gap-2"><Eyebrow>{ago(root.created_at)} · to {to?.name.split(' ')[0] ?? 'someone'}</Eyebrow>{flow.reachedOwner ? <Chip tone="ok">answered</Chip> : flow.waiting ? <Chip tone="warn">in progress</Chip> : <Chip>{flow.steps.length === 1 ? 'no hand-offs' : 'finished'}</Chip>}</div>
                <FlowTrail flow={flow} byId={data.byId} className="mt-2" />
              </HqCard>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
