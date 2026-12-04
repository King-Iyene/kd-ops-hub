// DECISIONS: two short groups found by plain rules (see asks.ts): asks only a permission can fix, and the same question asked again and again.
// Reading only. The link opens the screen where the fix is made; nothing is written from here.
import { useMemo } from 'react';
import { ago } from '../helpers';
import type { CrewAgent } from '../crewDb';
import { accessGroups, repeatedAsks, type Ask } from './asks';
import type { DecisionItem, Navigate } from './logic';
import { Btn, Chip, Eyebrow, HqCard } from './ui';

const textOf = (i: DecisionItem) => (i.kind === 'proposal' ? `${i.proposal.summary} ${i.proposal.rationale ?? ''}` : i.kind === 'question' ? i.message.body : i.order.text);
const agentOf = (i: DecisionItem) => (i.kind === 'proposal' ? i.proposal.agent_id : i.kind === 'question' ? i.message.from_agent : i.order.agent_id);
const title = (s: string) => (s.length > 100 ? s.slice(0, 100) + '…' : s);

export function AsksPanel({ items, byId, onNavigate }: { items: DecisionItem[]; byId: Map<string, CrewAgent>; onNavigate?: Navigate }) {
  const asks = useMemo<Ask[]>(() => items.map((i) => ({ id: i.id, at: i.at, text: textOf(i), agentId: agentOf(i) })), [items]);
  const access = useMemo(() => accessGroups(asks), [asks]);
  const repeats = useMemo(() => repeatedAsks(asks), [asks]);
  if (access.length === 0 && repeats.length === 0) return null;
  const who = (id: string | null) => (id ? byId.get(id)?.name.split(' ')[0] : null) ?? 'An agent';
  return (
    <div className="space-y-3" data-testid="asks-panel">
      {access.map((g) => (
        <HqCard key={g.target} flat className="hq-pad">
          <div className="flex flex-wrap items-center gap-2"><Eyebrow>Blocked by access</Eyebrow><Chip tone="warn">{g.items.length} waiting</Chip><span className="text-xs text-muted-foreground">oldest {ago(g.oldest)}</span>{onNavigate ? <Btn className="ml-auto min-h-8 px-3 py-1" onClick={() => onNavigate('settings', { sub: 'permissions' })}>Open permissions</Btn> : null}</div>
          <p className="mt-1 text-sm text-muted-foreground">{g.target === 'other' ? 'These can only be fixed by giving access.' : `These need access to ${g.target}.`} One change can clear them all.</p>
          <ul className="mt-2 space-y-1 text-sm">{g.items.map((a) => <li key={a.id} className="[overflow-wrap:anywhere]"><span className="font-semibold">{who(a.agentId)}</span> · {title(a.text)}</li>)}</ul>
        </HqCard>
      ))}
      {repeats.map((g) => (
        <HqCard key={g.items[0].id} flat className="hq-pad">
          <div className="flex flex-wrap items-center gap-2"><Eyebrow>Asked again</Eyebrow><Chip tone="signal">{g.items.length} times</Chip><span className="text-xs text-muted-foreground">{who(g.agentId)} · waiting since {ago(g.oldest)}</span></div>
          <p className="mt-1 text-sm text-muted-foreground">The same question, so one answer can clear them. Oldest first:</p>
          <ul className="mt-2 space-y-1 text-sm">{g.items.map((a) => <li key={a.id} className="[overflow-wrap:anywhere]">{title(a.text)} <span className="text-xs text-muted-foreground">{ago(a.at)}</span></li>)}</ul>
        </HqCard>
      ))}
    </div>
  );
}
