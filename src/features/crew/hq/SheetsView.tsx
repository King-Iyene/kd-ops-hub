// MEMORY → Data sheets: figures an agent worked out once and saved, so everyone quotes the same numbers. Read only.
import { useMemo, useState } from 'react';
import { ago } from '../helpers';
import { sheetGrid, sheetIsOld } from './dataSheets';
import { useSheets } from './hooks';
import { Chip, EmptyState, ErrorState, Eyebrow, HqCard, LoadingRows } from './ui';
import type { HqData } from './useHq';

export function SheetsView({ data }: { data: HqData }) {
  const q = useSheets(true);
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => q.data ?? [], [q.data]);
  const sel = useMemo(() => list.find((s) => s.slug === open) ?? list[0], [list, open]);
  if (q.isLoading) return <LoadingRows rows={3} label="Loading the data sheets" />;
  if (q.error) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (!list.length) return <EmptyState title="No data sheets yet">When an agent works out a figure the team keeps needing (a monthly total, a headcount), it saves it here once so nobody adds it up twice.</EmptyState>;
  const grid = sel ? sheetGrid(sel) : null;
  const now = Date.now();
  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <HqCard flat className="hq-pad">
        <Eyebrow>Sheets</Eyebrow>
        <ul className="mt-2 space-y-1">
          {list.map((s) => (
            <li key={s.slug}><button type="button" onClick={() => setOpen(s.slug)} aria-current={sel?.slug === s.slug} className={`hq-focus w-full rounded-lg px-2 py-1.5 text-left text-sm ${sel?.slug === s.slug ? 'bg-muted font-bold' : 'hover:bg-muted'}`}>
              <span className="block truncate">{s.title}</span><span className="block text-xs text-muted-foreground">{s.rows.length} rows · {ago(s.updated_at)}</span>
            </button></li>
          ))}
        </ul>
      </HqCard>
      {sel && grid ? (
        <HqCard flat className="hq-pad min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Eyebrow>{sel.title}</Eyebrow>{sheetIsOld(sel.updated_at, now) ? <Chip tone="warn">Not refreshed for 2 weeks</Chip> : null}</div>
          <p className="mt-1 text-xs text-muted-foreground">Saved by {data.byId.get(sel.updated_by_agent ?? '')?.name.split(' ')[0] ?? 'an agent'} {ago(sel.updated_at)}{sel.note ? `. ${sel.note}` : ''}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr>{grid.head.map((h, i) => <th key={i} className="border-b border-border px-2 py-1 text-left text-xs font-bold text-muted-foreground">{h}</th>)}</tr></thead>
              <tbody>{grid.body.map((r, i) => <tr key={i} className="border-b border-border/50">{r.map((c, j) => <td key={j} className="hq-num px-2 py-1">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </HqCard>
      ) : null}
    </div>
  );
}
