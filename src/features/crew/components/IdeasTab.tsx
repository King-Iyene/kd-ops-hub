import { useState } from 'react';
import { ClampedText } from './ClampedText';
import { IdeaReply } from '../hq/IdeaReply';
import { Lightbulb, Plus } from 'lucide-react';
import { AutoTextarea as Textarea } from '../hq/Composer';
import { Btn, Chip, Face } from '../hq/ui';
import type { Tone } from '../hq/tones';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { CrewIdea, IdeaStatus } from '../crewDb';
import { useAddIdea, useCrewAgents, useCrewIdeas, useDecideIdea } from '../useCrew';
import { agentName, ago } from '../helpers';
import { Empty } from './shared';

type Group = 'new' | 'approved' | 'done';
const GROUPS: { key: Group; label: string; statuses: IdeaStatus[] }[] = [
  { key: 'new', label: 'To decide', statuses: ['open', 'triaged'] },
  { key: 'approved', label: 'Approved and building', statuses: ['approved', 'building'] },
  { key: 'done', label: 'Shipped and rejected', statuses: ['shipped', 'rejected'] },
];

const PRIORITY_TONE: Record<string, Tone> = { high: 'risk', medium: 'warn', low: 'neutral' };
const PRIORITY_EDGE: Record<string, string> = { high: '4 78% 56%', medium: '36 92% 52%', low: '215 14% 55%' };

function IdeaCard({ idea }: { idea: CrewIdea }) {
  const { toast } = useToast();
  const agents = useCrewAgents();
  const decide = useDecideIdea();
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const go = (decision: 'approve' | 'reject' | 'building' | 'shipped', done: string) =>
    decide.mutate({ id: idea.id, decision, note }, { onSuccess: () => { setNote(''); toast({ title: done }); }, onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }) });
  const final = idea.status === 'shipped' || idea.status === 'rejected';
  const who = (agents.data ?? []).find((x) => x.id === idea.requested_by);
  const backers = idea.supporters.map((sp) => (agents.data ?? []).find((x) => x.id === sp.agent)).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 5);
  return (
    <div style={{ boxShadow: `inset 3px 0 0 hsl(${PRIORITY_EDGE[idea.priority] ?? PRIORITY_EDGE.low})` }} className="min-w-0 rounded-2xl border border-border bg-card p-4 pl-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Chip tone={PRIORITY_TONE[idea.priority] ?? 'neutral'}>{idea.priority} priority</Chip>
        <Chip tone="signal">{idea.status}</Chip>
        {idea.departments.length > 0 ? <span>{idea.departments.join(', ')}</span> : null}
        {idea.estimate ? <span>· estimate {idea.estimate}</span> : null}
        <span className="ml-auto">{ago(idea.created_at)}</span>
      </div>
      <h3 className="mt-2 text-base font-bold leading-snug">{idea.title}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">{idea.problem}</p>
      {idea.proposal ? <p className="mt-2 whitespace-pre-wrap rounded-xl bg-muted/50 p-2.5 text-sm [overflow-wrap:anywhere]"><span className="font-bold">Build: </span>{idea.proposal}</p> : null}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {backers.length > 0 ? <span className="flex -space-x-2" aria-hidden>{backers.map((a) => <Face key={a.id} agent={a} size={24} />)}</span> : who ? <Face agent={who} size={24} /> : null}
        <span className="text-xs font-semibold text-muted-foreground">{idea.support_count} need{idea.support_count === 1 ? 's' : ''} it · {idea.requested_by ? who?.name.split(' ')[0] ?? 'Someone' : 'You'}</span>
        {(idea.supporters.length > 1 || idea.spec) ? <button type="button" onClick={() => setOpen((v) => !v)} className="hq-focus rounded text-xs font-bold text-[hsl(var(--hq-signal-ink))] hover:underline">{open ? 'Hide' : 'Show'} who needs it{idea.spec ? ' and the spec' : ''}</button> : null}
      </div>
      {open ? (
        <div className="mt-2 space-y-2 text-xs">
          {idea.supporters.map((sp, i) => <p key={i}><span className="font-bold">{agentName(agents.data, sp.agent)}</span> ({sp.department}): {sp.note}</p>)}
          {idea.spec ? <div className="rounded-xl bg-muted/60 p-3"><ClampedText text={idea.spec} lines={8} /></div> : null}
        </div>
      ) : null}
      {idea.owner_note ? <p className="mt-2 text-xs text-muted-foreground">Your note: {idea.owner_note}</p> : null}
      <IdeaReply idea={idea} />
      {!final ? (
        <div className="mt-3 space-y-2">
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={1} placeholder="A note (a reason when you reject: the agents learn from it)" />
          <div className="flex flex-wrap gap-2">
            {idea.status === 'open' || idea.status === 'triaged' ? <Btn tone="go" disabled={decide.isPending} onClick={() => go('approve', 'Approved: Engineering writes the spec and proposes the build')}>Approve</Btn> : null}
            {idea.status === 'approved' ? <Btn tone="soft" disabled={decide.isPending} onClick={() => go('building', 'Marked as being built')}>Mark building</Btn> : null}
            {idea.status === 'approved' || idea.status === 'building' ? <Btn tone="soft" disabled={decide.isPending} onClick={() => go('shipped', 'Marked as shipped: everyone who asked is told')}>Mark shipped</Btn> : null}
            <Btn tone="ghost" disabled={decide.isPending} onClick={() => go('reject', 'Rejected: the agents who asked will learn from it')}>Reject</Btn>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function AddIdea() {
  const { toast } = useToast();
  const add = useAddIdea();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [problem, setProblem] = useState('');
  const [proposal, setProposal] = useState('');
  const valid = title.trim().length >= 5 && problem.trim().length >= 10;
  if (!open) return <Btn tone="soft" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add something you want built</Btn>;
  const field = 'w-full rounded-lg border border-input bg-background px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <p className="mb-2 text-sm font-bold">Something you want built</p>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short title" aria-label="Short title" className={cn(field, 'mb-2 h-10')} />
      <Textarea value={problem} onChange={(e) => setProblem(e.target.value)} rows={2} placeholder="What is the problem, or what do you want to happen?" className="mb-2" />
      <Textarea value={proposal} onChange={(e) => setProposal(e.target.value)} rows={1} placeholder="How you imagine it (optional)" />
      <div className="mt-2 flex gap-2">
        <Btn tone="go" disabled={!valid || add.isPending} onClick={() => add.mutate({ title, problem, proposal }, {
          onSuccess: () => { setTitle(''); setProblem(''); setProposal(''); setOpen(false); toast({ title: 'Added as approved', description: 'The Head of Engineering is told to spec it and propose the build.' }); },
          onError: (e) => toast({ title: 'Not added', description: e.message, variant: 'destructive' }),
        })}>Add (counts as approved)</Btn>
        <Btn onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </div>
  );
}

export function IdeasTab() {
  const [group, setGroup] = useState<Group>('new');
  const ideas = useCrewIdeas();
  const g = GROUPS.find((x) => x.key === group)!;
  const countOf = (x: (typeof GROUPS)[number]) => (ideas.data ?? []).filter((i) => x.statuses.includes(i.status)).length;
  const list = (ideas.data ?? []).filter((i) => g.statuses.includes(i.status)).sort((a, b) => b.support_count - a.support_count || b.created_at.localeCompare(a.created_at));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-muted p-1" role="tablist" aria-label="Ideas">
          {GROUPS.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={group === x.key} onClick={() => setGroup(x.key)} className={cn('hq-focus rounded-lg px-3 py-1 text-xs font-bold transition', group === x.key ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}>
              {x.label}<span className="hq-num ml-1.5 text-muted-foreground">{countOf(x)}</span>
            </button>
          ))}
        </div>
        <p className="flex min-w-[14rem] flex-1 items-center gap-2 text-xs text-muted-foreground"><Lightbulb className="h-4 w-4 shrink-0 text-[hsl(262_70%_62%)]" aria-hidden />Agents file an idea when a job is done by hand again and again. The most needed come first. Nothing is built until you approve.</p>
      </div>
      <AddIdea />
      {ideas.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {!ideas.isLoading && list.length === 0 ? <Empty>Nothing here yet.</Empty> : null}
      <div className="grid gap-3 xl:grid-cols-2">{list.map((i) => <IdeaCard key={i.id} idea={i} />)}</div>
    </div>
  );
}
