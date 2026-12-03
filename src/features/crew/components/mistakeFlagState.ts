export interface MistakeFlag {
  id: string;
  kind: string;
  note: string;
  status: 'open' | 'confirmed' | 'dismissed';
  decision_note: string | null;
  vetoed: boolean;
  owner_seen_at: string | null;
  created_at: string;
  decided_at: string | null;
  agent: { name: string | null; title: string | null } | null;
  manager: { name: string | null } | null;
}

export interface FlagAction { action: 'agree' | 'veto' | 'confirm' | 'dismiss'; label: string; danger?: boolean }

/** What a flag says and which buttons the owner gets. A ruling by the manager stands unless the owner vetoes it. */
export function flagState(f: Pick<MistakeFlag, 'status' | 'manager'>): { headline: string; actions: FlagAction[] } {
  const who = f.manager?.name ?? 'The manager';
  if (f.status === 'open') {
    return { headline: `${who} has not ruled on this yet.`, actions: [{ action: 'confirm', label: 'Count it as a mistake', danger: true }, { action: 'dismiss', label: 'Dismiss' }] };
  }
  if (f.status === 'confirmed') {
    return { headline: `${who} ruled: logged as a mistake.`, actions: [{ action: 'agree', label: 'Fine, it stands' }, { action: 'veto', label: 'Veto: remove the mistake', danger: true }] };
  }
  return { headline: `${who} ruled: dismissed, not logged.`, actions: [{ action: 'agree', label: 'Fine, it stands' }, { action: 'veto', label: 'Veto: log it as a mistake', danger: true }] };
}
