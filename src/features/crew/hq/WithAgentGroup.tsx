// "Waiting for <agent>'s answer": proposals the owner challenged. They are with the agent now, not waiting for him, so they are out of the stack, the tiles and
// every badge. When the agent writes back they return to the stack with its reply above them. Derived from the messages; nothing is stored.
import { useState } from 'react';
import { Check, Clock, X } from 'lucide-react';
import { AutoTextarea as Textarea } from './Composer';
import type { CrewProposal, CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import type { HqActions } from './actions';
import { challengeText } from './logic';
import { PickupChip } from './Receipts';
import { Btn, Chip, Face, Prose } from './ui';
import type { HqData } from './useHq';

function Line({ w, data, actions, paused }: { w: { proposal: CrewProposal; challenge: CrewMessage }; data: HqData; actions: HqActions; paused: ReadonlySet<string> }) {
  const { proposal: p, challenge: c } = w;
  const agent = data.byId.get(p.agent_id);
  const first = agent?.name.split(' ')[0] ?? 'the agent';
  const [rejecting, setRejecting] = useState(false);
  const [why, setWhy] = useState('');
  const text = challengeText(c, p.summary);
  return (
    <li className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-start gap-3">
        {agent ? <Face agent={agent} size={32} paused={paused.has(agent.id)} /> : <span className="h-10 w-10 shrink-0 rounded-full bg-muted" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold [overflow-wrap:anywhere]">{p.summary}</p>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><Chip tone="warn">Challenged: waiting for {first}</Chip>asked {ago(c.created_at)}{agent ? <PickupChip agent={agent} sentAt={c.created_at} paused={paused.has(agent.id)} /> : null}</p>
          <div className="mt-2 rounded-xl bg-muted/60 p-2.5"><p className="hq-eyebrow">You asked</p><Prose text={text || '(no text)'} lines={3} className="mt-0.5" /></div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Btn tone="go" disabled={actions.deciding} onClick={() => actions.approve(p)}><Check className="h-4 w-4" />Accept</Btn>
        <Btn tone="soft" disabled={actions.deciding} aria-pressed={rejecting} onClick={() => setRejecting(!rejecting)}><X className="h-4 w-4" />Reject</Btn>
        <Btn disabled={actions.sending} onClick={() => actions.challenge(p, `Reminder, I am still waiting for your answer: ${text}`)}><Clock className="h-4 w-4" />Nudge</Btn>
      </div>
      {rejecting ? (
        <div className="mt-2 rounded-xl bg-muted/60 p-2">
          <Textarea aria-label="Why not" autoFocus value={why} onChange={(e) => setWhy(e.target.value)} rows={2} placeholder="Why not? They learn from it (optional)" className="bg-background" />
          <div className="mt-2 flex gap-2"><Btn tone="danger" disabled={actions.deciding} onClick={() => { actions.reject(p, why); setRejecting(false); }}>Confirm: reject</Btn><Btn onClick={() => setRejecting(false)}>Cancel</Btn></div>
        </div>
      ) : null}
    </li>
  );
}

export function WithAgentGroup({ data, actions, paused }: { data: HqData; actions: HqActions; paused: ReadonlySet<string> }) {
  const list = data.withAgent;
  if (list.length === 0) return null;
  const names = [...new Set(list.map((w) => data.byId.get(w.proposal.agent_id)?.name.split(' ')[0] ?? 'the agent'))];
  const title = names.length === 1 ? `Waiting for ${names[0]}'s answer (${list.length})` : `Waiting for answers from ${names.length} agents (${list.length})`;
  return (
    <details className="rounded-2xl border border-border bg-muted/30 p-4">
      <summary className="cursor-pointer text-sm font-bold">{title}</summary>
      <p className="mt-2 text-xs text-muted-foreground">You challenged these. They come back to your stack, with the answer above them, when the agent writes back.</p>
      <ul className="mt-3 space-y-3">{list.map((w) => <Line key={w.proposal.id} w={w} data={data} actions={actions} paused={paused} />)}</ul>
    </details>
  );
}
