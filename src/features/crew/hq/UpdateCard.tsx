// One unread update (an alert, report, reminder or brief from an agent), with a visible Reply that opens an inline box, and the tick (Got it). Used in the
// quick inbox and on Today. A reply goes to the agent who wrote it; if that agent has left it goes to whoever took over, with the old message quoted.
import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, MessageSquare, Send } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { ClampedText } from '../components/ClampedText';
import type { CrewMessage } from '../crewDb';
import { ago } from '../helpers';
import type { HqActions } from './actions';
import { successorAnswer } from './logic';
import { PickupChip } from './Receipts';
import { Btn, Chip, Face } from './ui';
import type { HqData } from './useHq';

export function UpdateCard({ m, data, actions, paused, focus }: { m: CrewMessage; data: HqData; actions: HqActions; paused: ReadonlySet<string>; focus?: boolean }) {
  const agent = m.from_agent ? data.byId.get(m.from_agent) : undefined;
  const left = !!agent && !agent.active;
  const target = left ? data.successor(agent) : agent;
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [text, setText] = useState('');
  const [sentAt, setSentAt] = useState<string | null>(null);
  const first = target?.name.split(' ')[0];

  const send = () => {
    if (!text.trim() || !target || actions.sending) return;
    const body = left && agent ? successorAnswer(agent.name, m.body, text) : text.trim();
    actions.send(target.id, body, 'reply', () => {
      setSentAt(new Date().toISOString());
      setText(''); setOpen(false);
      actions.markUpdateRead([m.id]);   // answering it counts as having read it
    });
  };

  return (
    <li className={focus ? 'rounded-2xl border border-[hsl(var(--hq-signal))] bg-card/40 p-3 backdrop-blur-xl' : 'rounded-2xl border border-white/20 bg-card/30 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl'}>
      <div className="flex items-start gap-3">
        {agent ? <Face agent={agent} size={32} paused={paused.has(agent.id)} /> : null}
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="font-bold text-foreground">{agent?.name.split(' ')[0]}</span><Chip tone={m.kind === 'alert' || m.kind === 'challenge' ? 'risk' : 'neutral'}>{m.kind}</Chip>{ago(m.created_at)}<button type="button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand this update' : 'Collapse this update'} className="hq-focus ml-auto rounded-full p-1 hover:bg-white/10">{collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}</button></p>
          {collapsed ? <button type="button" onClick={() => setCollapsed(false)} className="mt-1 block w-full truncate text-left text-[13px] text-foreground/80">{m.body}</button> : <ClampedText text={m.body} lines={5} className="mt-1" textClassName="text-[15px] font-medium leading-relaxed text-foreground" buttonClassName="text-[hsl(var(--hq-signal-ink))]" />}
        </div>
      </div>
      {collapsed ? null : <div className="mt-2 flex flex-wrap items-center gap-2">
        {target ? <Btn tone="soft" aria-pressed={open} onClick={() => setOpen(!open)}><MessageSquare className="h-4 w-4" />Reply</Btn> : <span className="text-xs text-muted-foreground">Nobody took over their work, so there is nobody to reply to.</span>}
        <Btn tone="soft" aria-label="Got it" onClick={() => actions.markUpdateRead([m.id])}><Check className="h-4 w-4" />Got it</Btn>
        {sentAt && target ? <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground" role="status">Sent: {first} is on it <PickupChip agent={target} sentAt={sentAt} paused={paused.has(target.id)} /></span> : null}
      </div>}
      {!collapsed && open && target ? (
        <div className="mt-2 rounded-xl bg-muted/60 p-2">
          <Textarea aria-label={left ? `Reply, sent to ${first}` : `Reply to ${first}`} autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={2} className="bg-background"
            placeholder={left ? `Your reply goes to ${first}, who took over, with this message quoted…` : `Reply to ${first}…`}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } if (e.key === 'Escape') setOpen(false); }} />
          <div className="mt-2 flex flex-wrap items-center gap-2"><Btn tone="go" disabled={!text.trim() || actions.sending} onClick={send}><Send className="h-4 w-4" />Send</Btn><Btn onClick={() => setOpen(false)}>Cancel</Btn><span className="text-[11px] text-muted-foreground">Enter sends</span></div>
        </div>
      ) : null}
    </li>
  );
}
