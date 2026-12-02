// "From people who have left": old messages from agents who are no longer on the team. They are history, not something waiting on the owner, so they are
// kept out of every count and the stack. He can read them, dismiss them, or send his answer on to the colleague who took over (never to the agent who left).
import { useState } from 'react';
import { Check, Send, X } from 'lucide-react';
import { AutoTextarea as Textarea } from './Composer';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import type { HqActions } from './actions';
import { isQuestion } from './logic';
import { Btn, Chip, Face, Prose } from './ui';
import type { HqData } from './useHq';
import { enterToSend } from '../enterToSend';

/** The "left the team" chip, and who handles their work now. */
export function LeftChips({ agent, successor }: { agent?: CrewAgent; successor?: CrewAgent }) {
  if (!agent || agent.active) return null;
  return (
    <>
      <Chip tone="neutral">Left the team</Chip>
      {successor ? <Chip tone="signal">Now handled by {successor.name.split(' ')[0]}</Chip> : null}
    </>
  );
}

function Line({ m, data, actions }: { m: CrewMessage; data: HqData; actions: HqActions }) {
  const agent = m.from_agent ? data.byId.get(m.from_agent) : undefined;
  const successor = data.successor(agent);
  const question = isQuestion(m);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const oldName = agent?.name ?? 'an executive who has left';
  const to = successor?.name.split(' ')[0];
  return (
    <li className="rounded-2xl border border-border bg-card p-3">
      <div className="flex items-start gap-3">
        {agent ? <Face agent={agent} size={32} paused className="opacity-90" /> : <span className="h-10 w-10 shrink-0 rounded-full bg-muted" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><span className="text-sm font-bold text-foreground">{agent ? agent.name : 'Someone who has left'}</span>{agent?.title ? <span>{agent.title}</span> : null}<LeftChips agent={agent ?? ({ active: false } as CrewAgent)} successor={successor} /><Chip>{question ? 'Question' : m.kind}</Chip>{ago(m.created_at)}</p>
          <Prose text={m.body} lines={3} className="mt-1" />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {question && successor ? <Btn tone="go" aria-pressed={open} onClick={() => setOpen(!open)}><Send className="h-4 w-4" />Send this answer to {to}</Btn> : null}
        {question ? <Btn tone="soft" onClick={() => actions.dismissQuestion(m)}><X className="h-4 w-4" />Dismiss</Btn> : <Btn tone="soft" onClick={() => actions.markUpdateRead([m.id])}><Check className="h-4 w-4" />Got it</Btn>}
      </div>
      {question && !successor ? <p className="mt-2 text-xs text-muted-foreground">No one has taken over {oldName}&apos;s work, so there is nobody to send an answer to. You can dismiss it.</p> : null}
      {open && successor ? (
        <div className="mt-2 rounded-xl bg-muted/60 p-2">
          <Textarea aria-label={`Your answer, sent to ${to}`} autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={2} placeholder={`Your answer. ${to} gets it with ${oldName}'s question quoted.`} className="bg-background" onKeyDown={enterToSend(() => actions.answerForRetired(m, oldName, successor, text, () => { setOpen(false); setText(''); }), !!text.trim() && !actions.sending)} />
          <div className="mt-2 flex gap-2"><Btn tone="go" disabled={!text.trim() || actions.sending} onClick={() => actions.answerForRetired(m, oldName, successor, text, () => { setOpen(false); setText(''); })}><Send className="h-4 w-4" />Send to {to}</Btn><Btn onClick={() => setOpen(false)}>Cancel</Btn></div>
        </div>
      ) : null}
    </li>
  );
}

export function RetiredGroup({ data, actions }: { data: HqData; actions: HqActions }) {
  if (data.retired.length === 0) return null;
  return (
    <details className="rounded-2xl border border-border bg-muted/30 p-4">
      <summary className="cursor-pointer text-sm font-bold">From people who have left ({data.retired.length})</summary>
      <p className="mt-2 text-xs text-muted-foreground">These were sent before the team changed. They do not count as waiting for you.</p>
      <ul className="mt-3 space-y-3">{data.retired.slice(0, 30).map((m) => <Line key={m.id} m={m} data={data} actions={actions} />)}</ul>
    </details>
  );
}
