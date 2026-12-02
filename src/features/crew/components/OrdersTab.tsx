import { useMemo, useState } from 'react';
import { Gavel } from 'lucide-react';
import { AutoTextarea, Composer } from '../hq/Composer';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CrewOrder, OrderStatus } from '../crewDb';
import { useCrewAgents, useCrewOrders, useGiveOrder, useResolveOrder } from '../useCrew';
import type { Tone } from '../hq/tones';
import { Btn, Chip, Eyebrow, Face } from '../hq/ui';
import { Empty } from './shared';
import { ago } from '../helpers';

const TONE: Record<OrderStatus, Tone> = { given: 'neutral', accepted: 'ok', challenged: 'risk', vetoed: 'neutral', withdrawn: 'neutral', done: 'signal' };
const EDGE: Record<OrderStatus, string> = { given: '215 14% 58%', accepted: '152 58% 42%', challenged: '4 78% 56%', vetoed: '215 14% 40%', withdrawn: '215 14% 40%', done: '217 84% 58%' };
const OPEN: OrderStatus[] = ['given', 'accepted', 'challenged'];

function ChallengeBox({ o }: { o: CrewOrder }) {
  const { toast } = useToast();
  const resolve = useResolveOrder();
  const [note, setNote] = useState('');
  const go = (resolution: 'veto' | 'insist' | 'accept_challenge', msg: string) =>
    resolve.mutate({ id: o.id, resolution, note }, { onSuccess: () => toast({ title: msg }), onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }) });
  return (
    <div className="mt-3 rounded-xl border border-[hsl(var(--hq-risk)/0.35)] bg-[hsl(var(--hq-risk)/0.07)] p-3">
      <div className="flex items-center gap-2 text-sm font-bold text-[hsl(var(--hq-risk))]"><Gavel className="h-4 w-4" aria-hidden />Challenged: they say it would hurt</div>
      <p className="mt-1 whitespace-pre-wrap text-sm">{o.challenge}</p>
      <AutoTextarea className="mt-2" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Your answer (optional). They write the outcome down and learn from it." />
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn tone="soft" onClick={() => go('accept_challenge', 'You agreed with them: the order is withdrawn')} disabled={resolve.isPending}>They are right: drop it</Btn>
        <Btn tone="danger" onClick={() => go('veto', 'Vetoed: the order is cancelled')} disabled={resolve.isPending}>Veto</Btn>
        <Btn tone="go" onClick={() => go('insist', 'You insisted: they will comply and note their objection')} disabled={resolve.isPending}>Do it anyway</Btn>
      </div>
    </div>
  );
}

/** Orders: one short bar to give one, then the open ones (a challenged order first, it needs you) and the closed ones. */
export function OrdersTab() {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const orders = useCrewOrders();
  const give = useGiveOrder();
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const [show, setShow] = useState<'open' | 'closed'>('open');
  const byId = useMemo(() => new Map((agents.data ?? []).map((a) => [a.id, a])), [agents.data]);
  const all = orders.data ?? [];
  const open = all.filter((o) => OPEN.includes(o.status)).sort((a, b) => Number(b.status === 'challenged') - Number(a.status === 'challenged') || b.created_at.localeCompare(a.created_at));
  const closed = all.filter((o) => !OPEN.includes(o.status));
  const list = show === 'open' ? open : closed;

  const send = (_files: File[], done: () => void) => give.mutate({ agentId: to, text }, {
    onSuccess: () => { setText(''); done(); toast({ title: 'Order given', description: 'They may do it, or challenge it with evidence. You decide after.' }); },
    onError: (e) => toast({ title: 'Not sent', description: e.message, variant: 'destructive' }),
  });
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-3">
        <Eyebrow>Give an order</Eyebrow>
        <p className="mb-2 mt-0.5 text-xs text-muted-foreground">Different from a chat message: the agent must answer it. It can accept, or challenge it if it would hurt the company, and you then veto, insist or accept its argument.</p>
        <Composer ariaLabel="What must be done?" value={text} onChange={setText} sending={give.isPending} pictures={false} hint={false} sendLabel="Give the order" blockSend={!to || text.trim().length < 3}
          placeholder="What must be done?" onSubmit={send}
          leading={(
            <select value={to} onChange={(e) => setTo(e.target.value)} className="h-8 min-w-0 max-w-[14rem] flex-1 rounded-lg border border-input bg-background px-2 text-xs" aria-label="Who to order">
              <option value="">Choose who…</option>
              {(agents.data ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}: {a.title}</option>)}
            </select>
          )} />
      </div>

      <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Orders">
        {([['open', 'Open', open.length], ['closed', 'Closed', closed.length]] as const).map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={show === k} onClick={() => setShow(k)} className={cn('hq-focus rounded-lg px-3 py-1 text-xs font-bold transition', show === k ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
            {label}<span className="hq-num ml-1.5 text-muted-foreground">{n}</span>
          </button>
        ))}
      </div>

      {!orders.isLoading && list.length === 0 ? <Empty>{show === 'open' ? 'No open orders.' : 'Nothing closed yet.'}</Empty> : null}
      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {list.map((o) => {
          const a = byId.get(o.agent_id);
          return (
            <li key={o.id} style={{ boxShadow: `inset 3px 0 0 hsl(${EDGE[o.status]})` }} className="min-w-0 rounded-2xl border border-border bg-card p-3 pl-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {a ? <Face agent={a} size={28} /> : null}
                <span className="font-bold text-foreground">{a?.name ?? 'Someone'}</span>
                <Chip tone={TONE[o.status]}>{o.status}</Chip>
                <span className="ml-auto">{ago(o.created_at)}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{o.text}</p>
              {o.status === 'challenged' ? <ChallengeBox o={o} /> : null}
              {o.owner_response && o.status !== 'challenged' ? <p className="mt-2 text-xs text-muted-foreground">Your answer: {o.owner_response}</p> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
