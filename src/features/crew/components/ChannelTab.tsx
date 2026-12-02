import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerUpLeft, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CrewAgent, CrewMessage } from '../crewDb';
import { useCrewAgents, useCrewChannel, useMarkRead, useSay } from '../useCrew';
import { ago } from '../helpers';
import { dayLabel } from '../hq/chatLayout';
import { AttachmentThumbs, Composer } from '../hq/Composer';
import { Chip, Face } from '../hq/ui';
import type { Tone } from '../hq/tones';
import { Empty } from './shared';

const KIND_TONE: Record<string, Tone> = { challenge: 'risk', alert: 'warn', reminder: 'warn', report: 'signal', brief: 'ok', question: 'signal', reply: 'neutral' };

/** Who a message mentions: every "@First" that matches an executive's first name (case does not matter), once each. */
export function mentionsIn(text: string, agents: Pick<CrewAgent, 'id' | 'name'>[]): string[] {
  const found: string[] = [];
  for (const m of text.matchAll(/@([A-Za-z][A-Za-z'-]*)/g)) {
    const a = agents.find((x) => x.name.split(' ')[0].toLowerCase() === m[1].toLowerCase());
    if (a && !found.includes(a.id)) found.push(a.id);
  }
  return found;
}

type Show = 'all' | 'you' | 'between' | 'mine';
const SHOWS: { key: Show; label: string }[] = [{ key: 'all', label: 'Everything' }, { key: 'you', label: 'To you' }, { key: 'between', label: 'Between them' }, { key: 'mine', label: 'From you' }];
const inShow = (m: CrewMessage, s: Show) => s === 'all' || (s === 'you' ? m.to_owner : s === 'mine' ? m.from_agent === null : m.from_agent !== null && !m.to_owner);

/**
 * The team channel: every message the executives send to you or to each other, and yours to them, in one feed. Filter it (to you, between them, from you), search it,
 * tag someone with @name to write to them (several tags write to each), attach a picture, or press Reply on a message to tag its sender.
 */
export function ChannelTab() {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const channel = useCrewChannel();
  const markRead = useMarkRead();
  const say = useSay();
  const [body, setBody] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [q, setQ] = useState('');
  const bottom = useRef<HTMLDivElement>(null);
  const first = (a?: CrewAgent) => a?.name.split(' ')[0] ?? 'Someone';
  const byId = useMemo(() => new Map((agents.data ?? []).map((a) => [a.id, a])), [agents.data]);

  const all = useMemo(() => [...(channel.data ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at)), [channel.data]);
  const needle = q.trim().toLowerCase();
  const feed = useMemo(() => all.filter((m) => inShow(m, show) && (!needle || m.body.toLowerCase().includes(needle))), [all, show, needle]);
  const unreadIds = all.filter((m) => m.to_owner && !m.read_at && m.from_agent).map((m) => m.id).join(',');
  useEffect(() => { if (unreadIds) markRead.mutate(unreadIds.split(',')); // reading the channel clears its unread mark
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadIds]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [feed.length, show]);

  const tagged = mentionsIn(body, agents.data ?? []);
  const send = async (files: File[], done: () => void) => {
    if (tagged.length === 0) return;
    try {
      for (const id of tagged) await say.mutateAsync({ agentId: id, body: body.trim(), files });
      setBody(''); done();
    } catch (e) { toast({ title: 'Not sent', description: (e as Error).message, variant: 'destructive' }); }
  };
  const tag = (a: CrewAgent) => setBody((b) => (b && !b.endsWith(' ') ? b + ' ' : b) + '@' + first(a) + ' ');

  const line = (m: CrewMessage, i: number) => {
    const from = m.from_agent ? byId.get(m.from_agent) : undefined;
    const to = m.to_agent ? byId.get(m.to_agent) : undefined;
    const showDay = i === 0 || new Date(feed[i - 1].created_at).toDateString() !== new Date(m.created_at).toDateString();
    const mine = m.from_agent === null;
    const fresh = m.to_owner && !m.read_at;
    return (
      <div key={m.id}>
        {showDay ? <p className="hq-eyebrow sticky top-0 z-10 -mx-1 bg-card/90 px-1 py-2 text-center backdrop-blur" role="separator">{dayLabel(new Date(m.created_at), new Date())}</p> : null}
        <article className={cn('group flex gap-3 rounded-xl px-2.5 py-2 transition hover:bg-muted/40', mine && 'bg-[hsl(var(--hq-signal)/0.07)]', fresh && 'bg-[hsl(var(--hq-warn)/0.08)]')}>
          {from ? <Face agent={from} size={36} className="shrink-0 self-start" /> : <span className="flex h-9 w-9 shrink-0 items-center justify-center self-start rounded-full bg-[hsl(var(--hq-signal))] text-[11px] font-bold text-white">You</span>}
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <span className="font-bold">{mine ? 'You' : first(from)}</span>
              {from ? <span className="text-xs text-muted-foreground">{from.title}</span> : null}
              <span className="text-xs text-muted-foreground">to {m.to_owner ? <span className="font-semibold text-foreground">you</span> : <span className="font-semibold text-foreground">@{first(to)}</span>}</span>
              {m.kind !== 'message' ? <Chip tone={KIND_TONE[m.kind] ?? 'neutral'}>{m.kind}</Chip> : null}
              <span className="ml-auto text-[11px] text-muted-foreground">{ago(m.created_at)}</span>
            </p>
            {m.attachments?.length && m.body === '(a picture)' ? null : <p className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed [overflow-wrap:anywhere]">{m.body}</p>}
            <AttachmentThumbs items={m.attachments} />
          </div>
          {from ? <button type="button" aria-label={`Reply to ${first(from)}`} title={`Reply to ${first(from)}`} onClick={() => tag(from)} className="hq-focus h-7 w-7 shrink-0 self-start rounded-lg p-1.5 text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"><CornerUpLeft className="h-4 w-4" /></button> : null}
        </article>
      </div>
    );
  };

  return (
    <div className="flex h-[min(74vh,46rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Show">
          {SHOWS.map((s) => (
            <button key={s.key} type="button" role="tab" aria-selected={show === s.key} onClick={() => setShow(s.key)} className={cn('hq-focus rounded-lg px-2.5 py-1 text-xs font-bold transition', show === s.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {s.label}<span className="hq-num ml-1.5 text-muted-foreground">{all.filter((m) => inShow(m, s.key)).length}</span>
            </button>
          ))}
        </div>
        <label className="ml-auto flex min-w-[10rem] flex-1 items-center gap-2 rounded-xl border border-input bg-background px-3 sm:max-w-[16rem]">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden /><span className="sr-only">Search the channel</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the channel" className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70" />
        </label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" role="log" aria-label="Team channel">
        {all.length === 0 ? <Empty>Nothing yet. When the executives write to you or to each other, it all appears here. Tag someone below to start.</Empty>
          : feed.length === 0 ? <Empty>Nothing matches.</Empty> : feed.map(line)}
        <div ref={bottom} />
      </div>
      <div className="space-y-2 border-t border-border p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground">Tag:</span>
          {(agents.data ?? []).slice(0, 15).map((a) => (
            <button key={a.id} type="button" onClick={() => tag(a)} className={cn('hq-focus inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-0.5 pr-2 text-[11px] font-semibold transition', tagged.includes(a.id) ? 'border-[hsl(var(--hq-signal)/0.7)] bg-[hsl(var(--hq-signal)/0.14)]' : 'border-border text-muted-foreground hover:bg-muted')}>
              <Face agent={a} size={20} />@{first(a)}
            </button>
          ))}
        </div>
        <Composer ariaLabel="Write to the team" value={body} onChange={setBody} sending={say.isPending} blockSend={tagged.length === 0} onSubmit={(files, done) => void send(files, done)}
          placeholder="Write to the team. Tag who you mean with @name, for example: @Hale ask @Joan about the VAT filing"
          hint={false} leading={<span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{tagged.length === 0 ? 'Tag at least one person with @name.' : 'To ' + tagged.map((id) => '@' + first(byId.get(id))).join(', ') + '. Enter sends, Shift+Enter is a new line.'}</span>} />
      </div>
    </div>
  );
}
