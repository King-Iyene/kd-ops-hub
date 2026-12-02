// "Tell someone something": pick who, type, send. At the top of the quick inbox, so he never has to go to the main chat for a one-line message.
import { useState } from 'react';
import type { CrewAgent } from '../crewDb';
import type { HqActions } from './actions';
import { Composer } from './Composer';
import { Eyebrow } from './ui';

export function QuickTell({ agents, actions }: { agents: CrewAgent[]; actions: HqActions }) {
  const [to, setTo] = useState('');
  const [text, setText] = useState('');
  const target = to || agents.find((a) => a.slug === 'cfo')?.id || agents[0]?.id || '';
  if (agents.length === 0) return null;
  return (
    <div>
      <Eyebrow className="mb-2">Message an agent</Eyebrow>
      <Composer ariaLabel="What to tell them" value={text} onChange={setText} sending={actions.sending} placeholder="e.g. Check this week's income against the emails"
        leading={(
          <select value={target} onChange={(e) => setTo(e.target.value)} aria-label="Who to tell" className="h-8 min-w-0 max-w-[11rem] rounded-lg border border-input bg-background px-2 text-xs">
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name.split(' ')[0]} · {a.title}</option>)}
          </select>
        )}
        onSubmit={(files, done) => actions.send(target, text.trim(), 'message', () => { setText(''); done(); }, files)} />
    </div>
  );
}
