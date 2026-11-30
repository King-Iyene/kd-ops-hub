// The "Model" box in an agent's profile: the model and thinking effort this agent runs on, and the owner's way to change them.
// The daemon runs exactly what is saved here (it is handed with each task), so what the screen shows is what runs. Nothing is written until the
// owner presses Save, and only when something changed.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useClaudeAccounts, useSetAgentClaudeAccount, useSetAgentModel } from '../useCrew';
import { Btn, Eyebrow } from './ui';

const MODEL_CHOICES: { id: string; label: string }[] = [
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5 (light, cheapest)' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5 (balanced)' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5 (strongest)' },
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
];
const EFFORT_CHOICES: { id: string; label: string }[] = [
  { id: '', label: 'Not set (default)' }, { id: 'low', label: 'Low' }, { id: 'medium', label: 'Standard (medium)' }, { id: 'high', label: 'High' },
];

export function AgentModelBox({ agentId, name, model, effort, advisor, account = null }: { agentId: string; name: string; model: string; effort: string | null; advisor: string | null; account?: string | null }) {
  const accounts = useClaudeAccounts();
  const setAccount = useSetAgentClaudeAccount();
  const [m, setM] = useState(model);
  const [e, setE] = useState(effort ?? '');
  const save = useSetAgentModel();
  const { toast } = useToast();
  const changed = m !== model || e !== (effort ?? '');
  const models = MODEL_CHOICES.some((c) => c.id === model) ? MODEL_CHOICES : [{ id: model, label: model }, ...MODEL_CHOICES];
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 p-3">
      <Eyebrow>Model</Eyebrow>
      <label className="mt-1 block text-xs text-muted-foreground">Model for {name.split(' ')[0]}
        <select aria-label={`Model for ${name}`} className="mt-0.5 block w-full min-w-0 rounded-md border bg-background px-2 py-1 text-sm font-semibold text-foreground" value={m} onChange={(ev) => setM(ev.target.value)}>
          {(models.some((c) => c.id === m) ? models : [{ id: m, label: m }, ...models]).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="mt-1.5 block text-xs text-muted-foreground">Thinking effort
        <select aria-label={`Thinking effort for ${name}`} className="mt-0.5 block w-full min-w-0 rounded-md border bg-background px-2 py-1 text-sm text-foreground" value={e} onChange={(ev) => setE(ev.target.value)}>
          {EFFORT_CHOICES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      {(accounts.data?.accounts.length ?? 0) > 0 ? (
        <label className="mt-1.5 block text-xs text-muted-foreground">Claude account
          <select aria-label={`Claude account for ${name}`} className="mt-0.5 block w-full min-w-0 rounded-md border bg-background px-2 py-1 text-sm text-foreground" value={account ?? ''}
            onChange={(ev) => setAccount.mutate({ agentId, accountId: ev.target.value || null }, { onError: (err) => toast({ title: 'Not saved', description: err instanceof Error ? err.message : String(err), variant: 'destructive' }) })}>
            <option value="">Follow the account in use</option>
            {accounts.data?.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
      ) : null}
      {advisor ? <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">advisor {advisor}</p> : null}
      <div className="mt-2 flex items-center gap-2">
        <Btn tone="soft" disabled={!changed || save.isPending} onClick={() => save.mutate({ agentId, model: m, effort: e }, {
          onSuccess: () => toast({ title: `${name.split(' ')[0]} will run on ${m}${e ? `, ${e} effort` : ''} from the next task` }),
          onError: (err) => toast({ title: 'Not saved', description: err instanceof Error ? err.message : String(err), variant: 'destructive' }),
        })}>Save</Btn>
        {changed ? <span className="text-xs text-muted-foreground">Not saved yet</span> : null}
      </div>
    </div>
  );
}
