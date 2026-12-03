import { useMemo, useState } from 'react';
import { ExternalLink, Link2, Pencil, Plus, Search } from 'lucide-react';
import { AutoTextarea } from '../hq/Composer';
import { useToast } from '@/hooks/use-toast';
import { useCrewKnowledge, useSetKnowledge } from '../useCrew';
import { Btn, Chip } from '../hq/ui';
import { Empty } from './shared';
import { ago } from '../helpers';
import { BRAIN_TEMPLATES } from '../brainTemplates';
import { buildLinkTopic, linkProblem, type LinkAudience } from '../knowledgeLink';

const FIELD = 'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** A topic saved by "Add a link" (everyone: links/..., finance team only: finance/links/...). */
const isLinkTopic = (t: string) => t.startsWith('links/') || t.startsWith('finance/links/');
const linkUrlOf = (body: string) => body.match(/^URL: (https:\/\/\S+)/m)?.[1] ?? null;

/** The company brain: what every agent reads first. Topics are cards you search and edit in place; a new topic opens from one button, so the screen is the knowledge, not an empty form. */
export function BrainTab() {
  const { toast } = useToast();
  const brain = useCrewKnowledge();
  const save = useSetKnowledge();
  const [editing, setEditing] = useState<string | null>(null);   // a topic being edited, or '' for a new one
  const [topic, setTopic] = useState('');
  const [body, setBody] = useState('');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);   // the "Add a link" form is open
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkNote, setLinkNote] = useState('');
  const [audience, setAudience] = useState<LinkAudience>('everyone');
  const linkInput = { url: linkUrl, name: linkName, note: linkNote, audience };
  const problem = linkProblem(linkInput);
  const closeLink = () => { setAdding(false); setLinkUrl(''); setLinkName(''); setLinkNote(''); setAudience('everyone'); };
  const saveLink = () => {
    if (problem) return;
    save.mutate(buildLinkTopic(linkInput), {
      onSuccess: () => { toast({ title: 'Link saved', description: audience === 'finance' ? 'Only Hale, Charles and Edmund can see it.' : 'Every agent can see it.' }); closeLink(); },
      onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
    });
  };
  const needle = q.trim().toLowerCase();
  const list = useMemo(() => (brain.data ?? []).filter((k) => !needle || k.topic.toLowerCase().includes(needle) || k.body.toLowerCase().includes(needle)), [brain.data, needle]);
  const open = (t: string, b: string, key: string) => { setEditing(key); setTopic(t); setBody(b); };
  const close = () => { setEditing(null); setTopic(''); setBody(''); };
  const doSave = () => save.mutate({ topic: topic.trim(), body }, {
    onSuccess: () => { toast({ title: 'Saved to the company brain' }); close(); },
    onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
  });
  const editor = (isNew: boolean) => (
    <div className="space-y-2">
      {isNew ? <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Topic (for example: offers)" aria-label="Topic" className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" /> : <p className="text-sm font-bold">{topic}</p>}
      <AutoTextarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} maxPx={420} aria-label="What the agents must know" placeholder="What the agents must know. Facts only; say where each fact came from." />
      <div className="flex gap-2"><Btn tone="go" disabled={topic.trim().length < 2 || save.isPending} onClick={doSave}>Save</Btn><Btn onClick={close}>Cancel</Btn></div>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-[14rem] flex-1 text-xs text-muted-foreground">What every agent reads first: clients, products, repos, money rules. Only you edit it directly. An agent that finds something wrong or missing proposes a change, which waits for you in Decisions.</p>
        <label className="flex min-w-[12rem] items-center gap-2 rounded-xl border border-input bg-background px-3 sm:max-w-xs">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden /><span className="sr-only">Search the brain</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the brain" className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70" />
        </label>
        {editing === null && !adding ? <Btn tone="soft" onClick={() => setAdding(true)}><Link2 className="h-4 w-4" />Add a link</Btn> : null}
        {editing === null ? <Btn tone="soft" onClick={() => open('', '', '')}><Plus className="h-4 w-4" />Add a topic</Btn> : null}
      </div>
      {adding ? (
        <div className="space-y-2 rounded-2xl border border-[hsl(var(--hq-signal)/0.4)] bg-card p-3">
          <p className="text-xs text-muted-foreground">Give the agents a document to know about: a Google Sheet or Doc, a Drive file or folder, or any page. They keep the link and open it when a task needs it (Google files through Drive, read-only). They never change it.</p>
          <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="Link (https://...)" aria-label="Link" inputMode="url" className={FIELD} />
          <input value={linkName} onChange={(e) => setLinkName(e.target.value)} placeholder="Short name (for example: KDS budget May to July)" aria-label="Name" className={FIELD} />
          <AutoTextarea value={linkNote} onChange={(e) => setLinkNote(e.target.value)} rows={3} maxPx={240} aria-label="What it is and when to read it" placeholder="What it is and when to read it. For example: the budget model; read it before any cash or budget question." />
          <fieldset className="flex flex-wrap items-center gap-3 text-sm">
            <legend className="sr-only">Who may see it</legend>
            <label className="flex items-center gap-2"><input type="radio" name="link-audience" checked={audience === 'everyone'} onChange={() => setAudience('everyone')} />Every agent</label>
            <label className="flex items-center gap-2"><input type="radio" name="link-audience" checked={audience === 'finance'} onChange={() => setAudience('finance')} />Finance team only (Hale, Charles, Edmund)</label>
          </fieldset>
          {problem && (linkUrl || linkName || linkNote) ? <p className="text-xs text-muted-foreground">{problem}</p> : null}
          <div className="flex gap-2"><Btn tone="go" disabled={!!problem || save.isPending} onClick={saveLink}>Save link</Btn><Btn onClick={closeLink}>Cancel</Btn></div>
        </div>
      ) : null}
      {editing === null && !adding ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Starter topics">
          <span className="text-xs text-muted-foreground">Start a topic:</span>
          {BRAIN_TEMPLATES.map((t) => {
            const have = (brain.data ?? []).find((k) => k.topic === t.topic);
            return <Btn key={t.topic} tone="ghost" className="min-h-8 px-3 py-1 text-xs" title={t.why} onClick={() => open(t.topic, have?.body ?? t.body, have ? t.topic : '')}>{have ? `Edit ${t.label}` : t.label}</Btn>;
          })}
        </div>
      ) : null}
      {editing === '' ? <div className="rounded-2xl border border-[hsl(var(--hq-signal)/0.4)] bg-card p-3">{editor(true)}</div> : null}
      {!brain.isLoading && (brain.data ?? []).length === 0 && editing !== '' ? <Empty>The brain is empty.</Empty> : null}
      {brain.data && brain.data.length > 0 && list.length === 0 ? <Empty>Nothing matches.</Empty> : null}
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.map((k) => (
          <li key={k.topic} style={{ boxShadow: 'inset 3px 0 0 hsl(262 70% 62%)' }} className="min-w-0 rounded-2xl border border-border bg-card p-4 pl-5">
            {editing === k.topic ? editor(false) : (
              <>
                <div className="flex items-center gap-2">
                  <h3 className="min-w-0 flex-1 truncate text-sm font-bold">{k.topic}</h3>
                  {isLinkTopic(k.topic) ? <Chip tone="meet">{k.topic.startsWith('finance/') ? 'link, finance only' : 'link'}</Chip> : null}
                  {k.updated_by_agent ? <Chip tone="meet">agent change, approved</Chip> : null}
                  {isLinkTopic(k.topic) && linkUrlOf(k.body) ? <a href={linkUrlOf(k.body) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Open ${k.topic}`} className="hq-focus rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><ExternalLink className="h-4 w-4" /></a> : null}
                  <span className="text-[11px] text-muted-foreground">{ago(k.updated_at)}</span>
                  <button type="button" aria-label={`Edit ${k.topic}`} onClick={() => open(k.topic, k.body, k.topic)} className="hq-focus rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><Pencil className="h-4 w-4" /></button>
                </div>
                <p className="mt-2 line-clamp-6 whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">{k.body}</p>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
