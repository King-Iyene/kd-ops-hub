// "Tell someone something": pick who, type, send. At the top of the quick inbox, so he never has to go to the main chat for a one-line message.
import { useState } from 'react';
import { Send } from 'lucide-react';
import type { CrewAgent } from '../crewDb';
import type { HqActions } from './actions';
import { Btn, Eyebrow } from './ui';

export function QuickTell({ agents, actions }: { agents: CrewAgent[]; actions: HqActions }) {
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const target = to || agents.find((a) => a.slug === 'cfo')?.id || agents[0]?.id || '';
  const go = () => { if (text.trim() && target) actions.send(target, text.trim(), 'message', () => setText('')); };
  if (agents.length === 0) return null;
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <Eyebrow className="mb-2">Tell someone something</Eyebrow>
      <div className="flex flex-wrap gap-2">
        <select value={target} onChange={(e) => setTo(e.target.value)} aria-label="Who to tell" className="h-10 rounded-xl border border-input bg-background px-2 text-sm">
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name.split(' ')[0]} · {a.title}</option>)}
        </select>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} aria-label="What to tell them" placeholder="e.g. Check this week's income against the emails" className="hq-focus h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm" />
        <Btn tone="go" onClick={go} disabled={!text.trim() || actions.sending}><Send className="h-4 w-4" />Send</Btn>
      </div>
    </div>
  );
}
