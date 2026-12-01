// Answer an idea right where it is shown: "do this", "build it this way", "not now". Goes to the agent who proposed it (to whoever took over if they have left),
// quoting the idea; a go-ahead ("do", "action", "build", "approve", "go") also tells the agent to carry it out and report. Sending marks the idea as answered.
import { useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import type { CrewIdea } from '../crewDb';
import { useCrewAgents } from '../useCrew';
import { useHqActions } from './actions';
import { useCrewAllAgents } from './hooks';
import { ideaReplyBody, isGoAhead, successorOf } from './logic';
import { useIdeaSeen } from './store';
import { Btn, Chip } from './ui';

export function IdeaReply({ idea }: { idea: Pick<CrewIdea, 'id' | 'title' | 'requested_by'> }) {
  const active = useCrewAgents();
  const all = useCrewAllAgents();
  const actions = useHqActions((active.data ?? []).filter((a) => a.active));
  const { seen, markSeen } = useIdeaSeen();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const byId = new Map([...(all.data ?? []), ...(active.data ?? [])].map((a) => [a.id, a]));
  const author = idea.requested_by ? byId.get(idea.requested_by) : undefined;
  const target = author && !author.active ? successorOf(author, byId) : author;
  if (!target) return null;   // the owner's own idea: there is nobody to answer
  const first = target.name.split(' ')[0];
  const send = () => {
    if (!text.trim() || actions.sending) return;
    actions.send(target.id, ideaReplyBody(idea.title, text), 'idea', () => { markSeen(idea.id); setText(''); setOpen(false); });
  };
  return (
    <div className="crew-hq mt-2">
      <div className="flex flex-wrap items-center gap-2">
        <Btn tone="soft" aria-pressed={open} onClick={() => setOpen(!open)}><MessageSquare className="h-4 w-4" />Reply</Btn>
        {seen.has(idea.id) ? <Chip tone="ok">You replied</Chip> : null}
      </div>
      {open ? (
        <div className="mt-2 rounded-xl bg-muted/60 p-2">
          <Textarea aria-label={`Reply about this idea, sent to ${first}`} autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={2} className="bg-background"
            placeholder={`For example: "do this", "build it this way…", "not now". Goes to ${first}.`}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } if (e.key === 'Escape') setOpen(false); }} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Btn tone="go" disabled={!text.trim() || actions.sending} onClick={send}><Send className="h-4 w-4" />Send to {first}</Btn>
            <Btn onClick={() => setOpen(false)}>Cancel</Btn>
            <span className="text-[11px] text-muted-foreground">{isGoAhead(text) ? `${first} is told to carry it out and report.` : 'Enter sends.'}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
