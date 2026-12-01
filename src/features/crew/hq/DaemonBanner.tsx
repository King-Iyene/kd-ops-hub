// A slim line at the top of every Crew HQ screen when the PC needs attention (Claude limit reached, a rejected key, the PC off...), so it is never a surprise.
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
    <div role="alert" className={cn('hq-notice flex flex-wrap items-center gap-x-4 gap-y-1', className)} data-tone="risk">
      <span className="hq-notice-dot" aria-hidden />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><b className="font-semibold">{top.title}</b><span className="text-muted-foreground"> · {top.why}{more > 0 ? ` (and ${more} more)` : ''}</span></span>
      {onOpen ? <button type="button" onClick={onOpen} className="hq-focus hq-notice-action">What to do</button> : null}
    </div>
  );
}
