// WORK → Claude Code: the go-aheads you approved that need a Claude Code session (the app's code, Vercel, Supabase, anything outside KDOps), each with a written brief.
import { useMemo, useState } from 'react';
import { Check, ClipboardCopy } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ago } from '../helpers';
import { useCrewProposals, useMarkDone } from '../useCrew';
import { briefFor, claudeCodeItems, listBrief } from './claudeCodeList';
import { Btn, Chip, EmptyState, ErrorState, Eyebrow, Face, HqCard, LoadingRows, Prose } from './ui';
import type { HqData } from './useHq';

export function ClaudeCodeQueue({ data }: { data: HqData }) {
  const approved = useCrewProposals('carry_out');
  const done = useMarkDone();
  const { toast } = useToast();
  const items = useMemo(() => claudeCodeItems(approved.data ?? []), [approved.data]);
  const [note, setNote] = useState<Record<string, string>>({});
  const name = (id: string) => data.byId.get(id)?.name.split(' ')[0] ?? 'An agent';
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast({ title: `${what} copied`, description: 'Paste it into a Claude Code chat.' }); }
    catch { toast({ title: 'Could not copy', description: 'Your browser blocked the clipboard.', variant: 'destructive' }); }
  };
  if (approved.isLoading) return <LoadingRows rows={2} label="Loading the Claude Code list" />;
  if (approved.error) return <ErrorState message={approved.error.message} onRetry={() => void approved.refetch()} />;
  return (
    <div className="space-y-4">
      <HqCard flat className="hq-pad">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><Eyebrow>Claude Code list</Eyebrow>
            <p className="mt-0.5 text-sm text-muted-foreground">Work the agents cannot do from inside the crew waits here with a written brief, so nothing stalls on &ldquo;I can&rsquo;t click that&rdquo;. Copy the whole list into a Claude Code chat and say &ldquo;run today&rsquo;s Claude Code list&rdquo;; then come back and press Mark done on each.</p></div>
          <Btn tone="go" disabled={items.length === 0} onClick={() => void copy(listBrief(items, name), 'The whole list')}><ClipboardCopy className="h-4 w-4" />Copy the whole list ({items.length})</Btn>
        </div>
      </HqCard>
      {items.length === 0 ? <EmptyState title="Nothing waiting for Claude Code">Approved changes to code, Vercel or Supabase appear here.</EmptyState> : (
        <ul className="space-y-3">
          {items.map((p) => {
            const a = data.byId.get(p.agent_id);
            return (
              <li key={p.id}>
                <HqCard flat className="hq-pad space-y-3">
                  <div className="flex flex-wrap items-center gap-2">{a ? <Face agent={a} size={28} /> : null}<span className="text-sm font-bold">{a?.name ?? 'An agent'}</span><Chip tone={p.risk === 'high' ? 'risk' : p.risk === 'medium' ? 'warn' : 'ok'}>{p.risk} risk</Chip><Chip>{p.action}</Chip><span className="ml-auto text-xs text-muted-foreground">approved · asked {ago(p.created_at)}</span></div>
                  <p className="font-semibold [overflow-wrap:anywhere]">{p.summary}</p>
                  {p.rationale ? <Prose text={p.rationale} lines={4} /> : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Btn tone="soft" onClick={() => void copy(briefFor(p, name(p.agent_id)), 'The brief')}><ClipboardCopy className="h-4 w-4" />Copy brief</Btn>
                    <input aria-label="What was done" value={note[p.id] ?? ''} onChange={(e) => setNote((n) => ({ ...n, [p.id]: e.target.value }))} placeholder="What was done, with the link" className="h-9 min-w-[12rem] flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none" />
                    <Btn tone="go" disabled={done.isPending} onClick={() => done.mutate({ id: p.id, note: note[p.id] }, { onError: () => toast({ title: 'Could not mark it done', variant: 'destructive' }) })}><Check className="h-4 w-4" />Mark done</Btn>
                  </div>
                </HqCard>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
