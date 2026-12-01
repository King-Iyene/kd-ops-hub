// A proper chat: the thread is the ONLY part that scrolls, it opens on the newest message, the box is pinned at the bottom and always visible, and a slim
// status line above it says where your last message has got to. Used in the agent profile drawer and in the office chat.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, Send } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { AvatarFace } from '@/features/office/AvatarFace';
import { useMyAvatar } from '@/features/office/data';
import { defaultAvatar } from '@/features/office/world/render';
import { useAuthStore } from '@/store/authStore';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { ClampedText } from '../components/ClampedText';
import { chatRows, chatStatus, isNearBottom, scrollAction } from './chatLayout';
import { Btn, Chip, Face } from './ui';
import type { Pickup } from './logic';

const MAX_BOX_PX = 144;   // about six lines
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Your own face, drawn from your office avatar, at the end of your messages. */
function OwnerFace() {
  const profile = useAuthStore((s) => s.profile);
  const { data } = useMyAvatar(profile?.id);
  if (!profile) return null;
  return <span className="hq-face" data-status="idle" role="img" aria-label="You"><AvatarFace avatar={data ?? defaultAvatar(profile.id)} size={28} /></span>;
}

export function ChatThread({ agent, firstName, thread, onSend, sending, pickup, notice, extras, placeholder, className, threadClassName, emptyText, dictation }: {
  /** with this, each message shows a face: the agent's (with their live status ring) and yours */
  agent?: Pick<CrewAgent, 'slug' | 'color' | 'status' | 'name'>;
  firstName: string;
  /** oldest first */
  thread: CrewMessage[];
  onSend: (text: string, clear: () => void) => void;
  sending: boolean;
  pickup: Pickup;
  /** a line that must not be missed, shown above the box (for example "paused") */
  notice?: ReactNode;
  /** extra buttons next to Send (the microphone) */
  extras?: ReactNode;
  placeholder?: string;
  className?: string;
  threadClassName?: string;
  emptyText?: string;
  /** text from the microphone: it fills the box */
  dictation?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [pill, setPill] = useState(false);
  const opened = useRef(true);
  const lastCount = useRef(0);
  const near = useRef(true);
  const rows = useMemo(() => chatRows(thread, new Date()), [thread]);
  const status = chatStatus(thread, pickup, firstName);

  // opens on the newest; afterwards scrolls down only for your own message or when you are already near the bottom, else offers "Jump to latest"
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const last = thread[thread.length - 1];
    const act = scrollAction({ opened: opened.current && thread.length > 0, prevCount: lastCount.current, nextCount: thread.length, lastIsMine: !!last && last.from_agent === null, nearBottom: near.current });
    if (thread.length > 0) opened.current = false;
    lastCount.current = thread.length;
    if (act === 'bottom') { el.scrollTop = el.scrollHeight; near.current = true; setPill(false); }
    else if (act === 'pill') setPill(true);
  }, [thread]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    near.current = isNearBottom(el);
    if (near.current) setPill(false);
  };
  const jump = () => { const el = scroller.current; if (el) { el.scrollTop = el.scrollHeight; near.current = true; setPill(false); } };

  useEffect(() => { if (dictation) setText(dictation); }, [dictation]);

  // the box grows with what is typed, up to about six lines, then scrolls inside itself
  useEffect(() => {
    const t = box.current;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, MAX_BOX_PX) + 'px';
  }, [text]);

  const go = () => { if (text.trim() && !sending) onSend(text.trim(), () => setText('')); };

  return (
    <div className={cn('crew-hq flex min-h-0 flex-1 flex-col', className)}>
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} role="log" aria-live="polite" aria-label={`Messages with ${firstName}`} className={cn('h-full space-y-1 overflow-y-auto overflow-x-hidden px-4 py-3', threadClassName)}>
          {thread.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">{emptyText ?? `Nothing with ${firstName} yet. Say what you need: they answer, and push back if you are wrong.`}</p> : null}
          {rows.map((r) => r.kind === 'day' ? (
            <p key={r.key} className="hq-eyebrow py-2 text-center" role="separator">{r.label}</p>
          ) : (
            <div key={r.key} className={cn('flex items-end gap-2', r.mine ? 'flex-row-reverse' : 'flex-row', r.first && 'pt-2')}>
              {agent ? <span className="w-9 shrink-0">{r.last ? (r.mine ? <OwnerFace /> : <Face agent={agent} size={28} />) : null}</span> : null}
              <div className={cn('flex min-w-0 max-w-[88%] flex-col', r.mine ? 'items-end' : 'items-start')}>
                <div className={cn('px-3.5 py-2 text-sm leading-relaxed', r.mine ? 'hq-bubble-mine rounded-2xl rounded-br-md' : 'hq-bubble-theirs rounded-2xl rounded-bl-md')}>
                  {!r.mine && r.m.kind !== 'message' && r.m.kind !== 'reply' ? <span className="mb-0.5 block text-[11px] font-bold uppercase tracking-wide opacity-80">{r.m.kind}</span> : null}
                  <ClampedText text={r.m.body} lines={5} buttonClassName={r.mine ? 'text-current opacity-90' : undefined} />
                </div>
                {r.last ? <p className="mt-0.5 px-1 text-[11px] text-muted-foreground">{r.mine ? 'You' : firstName} · {clock(r.m.created_at)}</p> : null}
              </div>
            </div>
          ))}
        </div>
        {pill ? (
          <button type="button" onClick={jump} className="hq-focus hq-signal-btn absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold shadow-lg">
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />New messages
          </button>
        ) : null}
      </div>

      <div className="shrink-0 border-t border-border bg-card px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        {notice}
        {status && pickup !== 'paused' ? <p className="mb-1.5 flex items-center gap-2 text-xs" role="status"><Chip tone={status.tone}>{status.text}</Chip></p> : null}
        <div className="flex items-end gap-2">
          <Textarea ref={box} aria-label={`Message ${firstName}`} value={text} rows={1} onChange={(e) => setText(e.target.value)} placeholder={placeholder ?? `Message ${firstName}…`}
            className="min-h-10 flex-1 resize-none bg-background py-2.5" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} />
          {extras}
          <Btn tone="go" onClick={go} disabled={!text.trim() || sending} aria-label="Send"><Send className="h-4 w-4" /><span className="hidden sm:inline">Send</span></Btn>
        </div>
        <p className="mt-1 text-[11px] text-muted-foreground">Enter sends · Shift+Enter for a new line</p>
      </div>
    </div>
  );
}
