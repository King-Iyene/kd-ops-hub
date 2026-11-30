// A slim line at the top of every Crew HQ screen when the PC needs attention (Claude limit reached, a rejected key, the PC off...), so it is never a surprise.
import { TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDaemonHealth } from '../useCrew';
import { headline, problemsOf } from './daemonProblems';

export function DaemonBanner({ onOpen, className }: { onOpen?: () => void; className?: string }) {
  const q = useDaemonHealth();
  const problems = problemsOf(q.data);
  const top = headline(problems);
  if (!top) return null;
  const more = problems.filter((p) => p.severity === 'red').length - 1;
  return (
    <div role="alert" className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[hsl(var(--hq-risk)/0.4)] bg-[hsl(var(--hq-risk)/0.08)] px-3 py-2 text-sm', className)}>
      <TriangleAlert className="h-4 w-4 shrink-0 text-[hsl(var(--hq-risk))]" aria-hidden />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><b>{top.title}.</b> {top.why}{more > 0 ? ` (and ${more} more)` : ''}</span>
      {onOpen ? <button type="button" onClick={onOpen} className="hq-focus shrink-0 rounded text-xs font-bold underline">What to do</button> : null}
    </div>
  );
}
