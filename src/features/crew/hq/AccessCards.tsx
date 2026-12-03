// "Access requests": what an agent could not reach and why. Grant or decline here; if the same thing keeps being asked, it suggests unlocking it for good.
import { useToast } from '@/hooks/use-toast';
import { ago } from '../helpers';
import type { CrewAgent } from '../crewDb';
import { askedBefore, suggestUnlock } from './dataSheets';
import { useAccessRequests, useDecideAccess } from './hooks';
import { Btn, Chip, HqCard, Section } from './ui';

export function AccessCards({ byId }: { byId: Map<string, CrewAgent> }) {
  const q = useAccessRequests(true);
  const decide = useDecideAccess();
  const { toast } = useToast();
  const all = q.data ?? [];
  const open = all.filter((r) => r.status === 'open');
  if (q.isError || open.length === 0) return null;
  const go = (id: string, status: 'granted' | 'declined') => decide.mutate({ id, status }, { onError: () => toast({ title: 'Could not save your answer', description: 'Try again in a moment.', variant: 'destructive' }) });
  return (
    <Section title="Access requests" hint="An agent could not reach something it needs. Granted only records your answer: you still change the access itself.">
      <ul className="space-y-2">
        {open.map((r) => (
          <li key={r.id}>
            <HqCard flat className="hq-pad space-y-2">
              <p className="text-sm"><span className="font-bold">{byId.get(r.agent_id)?.name.split(' ')[0] ?? 'An agent'}</span> asks for <span className="font-semibold">{r.what}</span> <span className="text-xs text-muted-foreground">· {ago(r.created_at)}</span></p>
              {r.why ? <p className="break-words text-sm text-muted-foreground">{r.why}</p> : null}
              {suggestUnlock(r, all) ? <p><Chip tone="warn">Asked {askedBefore(r, all) + 1} times: consider unlocking it for good</Chip></p> : null}
              <div className="flex gap-2"><Btn tone="soft" onClick={() => go(r.id, 'granted')} disabled={decide.isPending}>Granted</Btn><Btn tone="soft" onClick={() => go(r.id, 'declined')} disabled={decide.isPending}>Decline</Btn></div>
            </HqCard>
          </li>
        ))}
      </ul>
    </Section>
  );
}
