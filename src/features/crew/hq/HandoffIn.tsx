// Today: bring in a hand-off from another Claude chat. Paste the summary, pick who gets it, send. A button press, never automatic.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useGiveOrder } from '../useCrew';
import { AutoTextarea } from './Composer';
import { handoffOrder, handoffProblem, HANDOFF_MAX } from './handoffIn';
import { Btn, HqCard, Section } from './ui';
import type { HqData } from './useHq';

export function HandoffIn({ data }: { data: HqData }) {
  const { toast } = useToast();
  const order = useGiveOrder();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const hale = data.agents.find((a) => a.slug === 'cfo') ?? data.agents[0];
  const [to, setTo] = useState('');
  const target = data.agents.find((a) => a.id === to) ?? hale;
  if (!target) return null;
  const problem = handoffProblem(text);
  const send = () => order.mutate({ agentId: target.id, text: handoffOrder(text) }, {
    onSuccess: () => { toast({ title: `Sent to ${target.name.split(' ')[0]}` }); setText(''); setOpen(false); },
    onError: () => toast({ title: 'Not sent', description: 'Try again in a moment.', variant: 'destructive' }),
  });
  return (
    <Section title="Bring in a chat" hint="Worked something out in another Claude chat? Paste the summary here and the team gets it as your order."
      action={<Btn tone="soft" onClick={() => setOpen((v) => !v)}>{open ? 'Close' : 'Paste a hand-off'}</Btn>}>
      {open ? (
        <HqCard flat className="hq-pad space-y-3">
          <AutoTextarea value={text} onChange={(e) => setText(e.target.value)} rows={6} maxPx={360} aria-label="The hand-off" placeholder="Paste the summary or decision from the other chat." />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">For
              <select value={target.id} onChange={(e) => setTo(e.target.value)} aria-label="Who gets it" className="hq-focus h-9 rounded-lg border border-input bg-background px-2 text-sm">
                {data.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <span className="text-xs text-muted-foreground">{text.trim().length}/{HANDOFF_MAX}</span>
            <Btn tone="go" className="ml-auto" disabled={!!problem || order.isPending} onClick={send}>Send as an order</Btn>
          </div>
          {problem && text.trim() ? <p className="text-xs text-muted-foreground">{problem}</p> : null}
        </HqCard>
      ) : null}
    </Section>
  );
}
