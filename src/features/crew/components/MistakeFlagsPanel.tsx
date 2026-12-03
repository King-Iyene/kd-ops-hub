import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseMutation, useSupabaseQuery } from '@/queries/useSupabaseQuery';
import { cdb } from '../crewDb';
import { flagState, type MistakeFlag } from './mistakeFlagState';

const KEY = ['crew', 'mistake-flags'];

/**
 * Possible mistakes by the agents, in their own rose-coloured cards so they cannot be mistaken for an ordinary decision.
 * The database flags them; Hale (the head) rules on each and his ruling stands, but it is shown here so the owner can veto it.
 * A flag Hale has not ruled on yet can be ruled on here directly.
 */
export function MistakeFlagsPanel() {
  const qc = useQueryClient();
  const q = useSupabaseQuery<MistakeFlag[]>(
    KEY,
    () => cdb.from('crew_mistake_flags').select('id, kind, note, status, decision_note, vetoed, owner_seen_at, created_at, decided_at, agent:agent_id(name, title), manager:decided_by(name)').or('status.eq.open,owner_seen_at.is.null').order('created_at', { ascending: false }).limit(30) as never,
    { staleTime: 15_000, refetchInterval: 30_000, retry: 0 },
  );
  const rule = useSupabaseMutation<unknown, { id: string; action: 'agree' | 'veto' | 'confirm' | 'dismiss'; note?: string }>(
    (v) => cdb.rpc('crew_owner_rule_flag', { p_flag: v.id, p_action: v.action, p_note: v.note?.trim() ? v.note.trim() : null }) as never,
    { onSuccess: () => { void qc.invalidateQueries({ queryKey: KEY }); void qc.invalidateQueries({ queryKey: ['crew'] }); } },
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const rows = q.data ?? [];
  if (!rows.length) return null;
  return (
    <section aria-label="Mistake reviews" className="space-y-3" data-testid="mistake-flags">
      <h3 className="flex items-center gap-2 text-sm font-bold text-rose-700 dark:text-rose-300"><ShieldAlert className="h-4 w-4" /> Mistake reviews ({rows.length})</h3>
      {rows.map((f) => {
        const s = flagState(f);
        return (
          <div key={f.id} className="rounded-xl border-2 border-rose-500/60 bg-rose-50 p-4 text-sm shadow-sm dark:border-rose-400/50 dark:bg-rose-950/30">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              <span className="rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white">Mistake review</span>
              {f.agent?.name ?? 'An agent'}<span className="font-normal text-muted-foreground">{f.agent?.title}</span>
            </p>
            <p className="mt-2 whitespace-pre-wrap">{f.note}</p>
            <p className="mt-2 rounded-md bg-background/70 px-3 py-2">
              <span className="font-semibold">{s.headline}</span>
              {f.decision_note ? <span className="block text-muted-foreground">{f.decision_note}</span> : null}
            </p>
            <input
              value={notes[f.id] ?? ''}
              onChange={(e) => setNotes((n) => ({ ...n, [f.id]: e.target.value }))}
              placeholder="Your note (optional)"
              aria-label="Your note"
              className="mt-2 w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {s.actions.map((a) => (
                <button
                  key={a.action}
                  type="button"
                  disabled={rule.isPending}
                  onClick={() => rule.mutate({ id: f.id, action: a.action, note: notes[f.id] })}
                  className={a.danger ? 'rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50' : 'rounded-lg border border-border bg-background px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50'}
                >
                  {a.label}
                </button>
              ))}
            </div>
            {rule.isError ? <p className="mt-2 text-xs text-destructive">That did not go through. Try again.</p> : null}
          </div>
        );
      })}
    </section>
  );
}
