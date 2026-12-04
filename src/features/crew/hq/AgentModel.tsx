// The "Model" box in an agent's profile: the model and thinking effort this agent runs on, and the owner's way to change them.
// The daemon runs exactly what is saved here (it is handed with each task), so what the screen shows is what runs. Nothing is written until the
// owner presses Save, and only when something changed.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useClaudeAccounts, useSetAgentClaudeAccount, useSetAgentModel } from '../useCrew';
import { Btn, Eyebrow } from './ui';

const MODEL_CHOICES: { id: string; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'picked by the kind of work' },
  { id: 'claude-haiku-5-5', label: 'Haiku', hint: 'light, cheapest' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet', hint: 'balanced' },
  { id: 'claude-opus-5-5', label: 'Opus', hint: 'strongest' },
  { id: 'claude-fable-5-2', label: 'Fable', hint: 'Fable 5.2' },
];
const EFFORT_CHOICES: { id: string; label: string }[] = [
  { id: '', label: 'Auto' }, { id: 'low', label: 'Low' }, { id: 'medium', label: 'Medium' }, { id: 'high', label: 'High' },
];

/** A row of pills where exactly one is chosen (a radio group), instead of a drop-down: every choice is visible at once. */
function Pills({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string; hint?: string }[]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="hq-pills">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} title={o.hint} onClick={() => onChange(o.id)} className="hq-pill hq-focus">{o.label}</button>
      ))}
    </div>
  );
}

export function AgentModelBox({ agentId, name, model, effort, advisor, account = null }: { agentId: string; name: string; model: string; effort: string | null; advisor: string | null; account?: string | null }) {
  const accounts = useClaudeAccounts();
  const setAccount = useSetAgentClaudeAccount();
  const [m, setM] = useState(model);
  const [e, setE] = useState(effort ?? '');
  const save = useSetAgentModel();
  const { toast } = useToast();
  const changed = m !== model || e !== (effort ?? '');
  const models = MODEL_CHOICES.some((c) => c.id === m) ? MODEL_CHOICES : [...MODEL_CHOICES, { id: m, label: m, hint: 'set outside this screen' }];
  return (
    <div className="min-w-0 rounded-xl bg-muted/60 p-3">
      <Eyebrow>Model and effort</Eyebrow>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5"><span className="w-12 text-xs text-muted-foreground">Model</span><Pills label={`Model for ${name}`} value={m} options={models} onChange={setM} /></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5"><span className="w-12 text-xs text-muted-foreground">Effort</span><Pills label={`Thinking effort for ${name}`} value={e} options={EFFORT_CHOICES} onChange={setE} /></div>
      {m === 'auto' ? <p className="mt-2 text-xs text-muted-foreground">On Auto: the village picks for {name.split(' ')[0]} by the kind of work. Quick look-ups and sweeps run light, chat replies stay quick, and nothing is upgraded to a dearer model unless you set one.</p> : null}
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
          onSuccess: () => toast({ title: m === 'auto' ? `${name.split(' ')[0]} is on Auto from the next task` : `${name.split(' ')[0]} will run on ${m}${e ? `, ${e} effort` : ''} from the next task` }),
          onError: (err) => toast({ title: 'Not saved', description: err instanceof Error ? err.message : String(err), variant: 'destructive' }),
        })}>Save</Btn>
        {changed ? <span className="text-xs text-muted-foreground">Not saved yet</span> : null}
      </div>
    </div>
  );
}
