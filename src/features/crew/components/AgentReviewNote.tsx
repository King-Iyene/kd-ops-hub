import { Bot } from 'lucide-react';
import { useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { cdb } from '../crewDb';
import { reviewFlags } from './reviewFlags';

export interface AgentExpenseReview {
  id: string;
  recommendation: 'approve' | 'reject' | 'query';
  reason: string;
  checks: Record<string, unknown> | null;
  created_at: string;
  crew_agents: { name: string | null; title: string | null } | null;
}

const LABEL: Record<AgentExpenseReview['recommendation'], string> = { approve: 'Recommends approving', reject: 'Recommends rejecting', query: 'Recommends asking the claimant first' };

/** What the finance agents recommended about this claim. Advice only: the claim is approved or rejected by a person. Shown to approvers. */
export function AgentReviewNote({ expenseId }: { expenseId: string }) {
  const q = useSupabaseQuery<AgentExpenseReview[]>(
    ['crew', 'expense-reviews', expenseId],
    () => cdb.from('crew_expense_reviews').select('id, recommendation, reason, checks, created_at, crew_agents(name, title)').eq('expense_id', expenseId).order('created_at', { ascending: false }) as never,
    { staleTime: 30_000, retry: 0 },
  );
  const rows = q.data ?? [];
  if (!rows.length) return null;
  return (
    <div className="space-y-2" data-testid="agent-review-note">
      {rows.map((r) => {
        const flags = reviewFlags(r.checks);
        return (
          <div key={r.id} className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-xs">
            <p className="flex items-center gap-1.5 font-medium"><Bot className="h-3.5 w-3.5" /> {r.crew_agents?.name ?? 'A finance agent'}: {LABEL[r.recommendation]}</p>
            <p className="mt-1 whitespace-pre-wrap">{r.reason}</p>
            {flags.length > 0 && <p className="mt-1 text-muted-foreground">Checks: {flags.join('; ')}.</p>}
          </div>
        );
      })}
    </div>
  );
}
