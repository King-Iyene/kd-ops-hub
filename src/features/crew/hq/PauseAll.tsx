import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pause, Play } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cdb } from '../crewDb';
import { usePausedAgents } from '../components/PauseToggle';
import { pauseTargets } from './pauseTargets';
import { Btn } from './ui';

/**
 * One button to pause every agent at once (or resume them all when none is running). It uses the same owner-only database call as the pause toggle in
 * each profile, once per agent, so a paused agent is never woken and uses no tokens; messages to it wait until it is resumed.
 */
export function PauseAllButton({ agents }: { agents: { id: string; name: string }[] }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const paused = usePausedAgents().data;
  const pausedIds = new Set((paused ?? []).filter((r) => r.paused).map((r) => r.id));
  const running = agents.filter((a) => !pausedIds.has(a.id)).length;
  const pause = running > 0; // someone is working: the button pauses; everyone paused: it resumes

  const run = useMutation({
    mutationFn: async (wantPause: boolean) => {
      const ids = pauseTargets(agents, pausedIds, wantPause);
      const results = await Promise.all(ids.map(async (id) => {
        const r = (await (cdb.rpc('crew_set_paused', { p_agent: id, p_paused: wantPause }) as unknown as Promise<{ error: { message: string } | null }>));
        return r.error ? r.error.message : null;
      }));
      const failed = results.filter((x): x is string => !!x);
      return { done: ids.length - failed.length, failed: failed.length, firstError: failed[0] ?? '' };
    },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['crew'] }); },
  });

  const click = () => {
    if (!pause && !window.confirm(`Resume all ${agents.length} agents? Each one wakes once and reads its inbox, which uses tokens.`)) return;
    run.mutate(pause, {
      onSuccess: (r) => toast(r.failed
        ? { title: `${r.done} changed, ${r.failed} could not be`, description: r.firstError, variant: 'destructive' }
        : { title: pause ? `All ${r.done} agents are paused` : `All ${r.done} agents are back at work`, description: pause ? 'No wakes, no tokens. Messages to them wait until you resume.' : 'They will read their inboxes now.' }),
      onError: (e) => toast({ title: 'Could not change that', description: e instanceof Error ? e.message : String(e), variant: 'destructive' }),
    });
  };

  if (agents.length === 0) return null;
  return (
    <Btn tone={pause ? 'soft' : 'go'} onClick={click} disabled={run.isPending} aria-label={pause ? 'Pause all agents' : 'Resume all agents'} title={pause ? 'Stop waking every agent: no tokens used until you resume' : 'Wake every agent so they read their inboxes'}>
      {pause ? <><Pause className="h-4 w-4" />Pause all agents</> : <><Play className="h-4 w-4" />Resume all agents</>}
    </Btn>
  );
}
