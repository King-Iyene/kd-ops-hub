// "Changed on its own": every agent write that was applied without waiting for a click, so nothing moves in the app unseen.
import { useMemo, useState } from 'react';
import { ago } from '../helpers';
import type { CrewAgent } from '../crewDb';
import { autoChanges, autoCount } from './autoLog';
import { useAutoApplied } from './hooks';
import { Btn, Chip, EmptyState, HqCard, Section } from './ui';

export function AutoLogCard({ byId }: { byId: Map<string, CrewAgent> }) {
  const q = useAutoApplied();
  const [all, setAll] = useState(false);
  const list = useMemo(() => autoChanges(q.data), [q.data]);
  if (q.isError || (!q.isLoading && list.length === 0)) {
    return q.isError ? null : (
      <Section title="Changed on its own" hint="Agent writes that were applied without waiting for you.">
        <EmptyState compact title="Nothing changed on its own this week" />
      </Section>
    );
  }
  const day = autoCount(list, Date.now());
  const shown = all ? list : list.slice(0, 5);
  return (
    <Section title="Changed on its own" hint={`${day} in the last 24 hours. Agents apply task, client, vendor, expense-draft and record changes at once; invoices, budgets and anything paid or approved still wait for you.`}
      action={list.length > 5 ? <Btn tone="soft" onClick={() => setAll((v) => !v)}>{all ? 'Show fewer' : `Show all ${list.length}`}</Btn> : undefined}>
      <HqCard flat className="hq-pad">
        <ul className="divide-y divide-border">
          {shown.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-sm first:pt-0 last:pb-0">
              <Chip>{c.what}</Chip>
              <span className="min-w-0 flex-1 break-words">{c.summary}</span>
              <span className="text-xs text-muted-foreground">{byId.get(c.agentId)?.name.split(' ')[0] ?? 'An agent'}{c.table ? ` · ${c.table.replace(/_/g, ' ')}` : ''} · {ago(c.at)}</span>
            </li>
          ))}
        </ul>
      </HqCard>
    </Section>
  );
}
