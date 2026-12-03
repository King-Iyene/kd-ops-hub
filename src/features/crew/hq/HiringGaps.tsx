// Agents → Team: the areas nobody on the team covers, and a ready interview brief for each. Copy it, or hand it to Hale as an order.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useGiveOrder } from '../useCrew';
import { interviewBrief, teamGaps } from './hiring';
import { Btn, Chip, Eyebrow, HqCard } from './ui';
import type { HqData } from './useHq';

export function HiringGaps({ data }: { data: HqData }) {
  const { toast } = useToast();
  const order = useGiveOrder();
  const [open, setOpen] = useState<string | null>(null);
  const gaps = teamGaps(data.agents);
  const hale = data.agents.find((a) => a.slug === 'cfo');
  const team = data.agents.map((a) => a.name.split(' ')[0]);
  if (data.agents.length === 0 || gaps.length === 0) return null;
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast({ title: 'Brief copied' }); } catch { toast({ title: 'Could not copy', description: 'Select the text and copy it by hand.', variant: 'destructive' }); } };
  return (
    <HqCard flat className="hq-pad">
      <Eyebrow>Gaps in the team</Eyebrow>
      <p className="mt-0.5 text-sm text-muted-foreground">Jobs nobody on the team covers today. Hire for a gap, not for a person: open one for the interview brief.</p>
      <ul className="mt-3 space-y-2">
        {gaps.map((g) => {
          const brief = interviewBrief(g, team);
          return (
            <li key={g.key} className="rounded-xl bg-muted/50 p-3">
              <div className="flex flex-wrap items-center gap-2"><Chip tone="warn">No one covers this</Chip><span className="text-sm font-bold">{g.label}</span><Btn tone="soft" className="ml-auto min-h-8 px-3 py-1" onClick={() => setOpen(open === g.key ? null : g.key)}>{open === g.key ? 'Hide brief' : 'Interview brief'}</Btn></div>
              {open === g.key ? (
                <div className="mt-2 space-y-2">
                  <pre className="whitespace-pre-wrap break-words rounded-lg bg-background p-3 text-xs">{brief}</pre>
                  <div className="flex flex-wrap gap-2">
                    <Btn tone="soft" onClick={() => void copy(brief)}>Copy the brief</Btn>
                    {hale ? <Btn tone="go" disabled={order.isPending} onClick={() => order.mutate({ agentId: hale.id, text: `Prepare the hiring case for ${g.label}: who we would need, what they would own, and the first three questions to ask. Start from this brief and fill in the gaps with evidence from our work.\n\n${brief}` }, { onSuccess: () => toast({ title: 'Sent to Hale' }), onError: () => toast({ title: 'Not sent', description: 'Try again in a moment.', variant: 'destructive' }) })}>Ask Hale to prepare the case</Btn> : null}
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </HqCard>
  );
}
