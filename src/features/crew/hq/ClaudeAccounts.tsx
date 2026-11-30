// Claude accounts: which Claude account the agents run on. Each account is signed in ONCE on the PC (in its own folder, so the owner's own Claude Code login is never
// touched); here the owner adds it by name, switches the account everyone uses with one click, and can give one agent a different account. Nothing secret is stored or
// shown: an account is only a name and the short key of its sign-in folder.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAddClaudeAccount, useClaudeAccounts, useRemoveClaudeAccount, useUseClaudeAccount } from '../useCrew';
import { Btn, Chip, Eyebrow } from './ui';

export const accountKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^[^a-z]+/, '').slice(0, 24);

export function ClaudeAccountsCard() {
  const q = useClaudeAccounts();
  const add = useAddClaudeAccount();
  const remove = useRemoveClaudeAccount();
  const use = useUseClaudeAccount();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const key = accountKey(name);
  const accounts = q.data?.accounts ?? [];
  const active = q.data?.active ?? null;
  const fail = (e: unknown) => toast({ title: 'Not saved', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
  return (
    <section className="rounded-2xl border bg-card p-4" aria-label="Claude accounts">
      <Eyebrow>Claude accounts</Eyebrow>
      <p className="mt-1 text-sm">The agents run on the account chosen here. Switching takes effect from the next task. Sign each account in once on the PC; nothing secret is kept here.</p>
      {q.error ? <p role="alert" className="mt-2 text-xs text-destructive">Could not read the accounts.</p> : null}
      <ul className="mt-3 space-y-2">
        <li className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">The PC&rsquo;s normal login</span>
          {active === null ? <Chip tone="signal">In use</Chip> : <Btn tone="soft" disabled={use.isPending} onClick={() => use.mutate(null, { onError: fail })}>Use this</Btn>}
        </li>
        {accounts.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold">{a.name}</span><span className="text-xs text-muted-foreground">key {a.profile}</span>
            {active === a.id ? <Chip tone="signal">In use</Chip> : <Btn tone="soft" disabled={use.isPending} onClick={() => use.mutate(a.id, { onSuccess: () => toast({ title: `The agents will use ${a.name} from the next task` }), onError: fail })}>Use this</Btn>}
            <Btn tone="ghost" disabled={remove.isPending} aria-label={`Remove ${a.name}`} onClick={() => remove.mutate(a.id, { onError: fail })}>Remove</Btn>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-0 text-xs text-muted-foreground">New account name
          <input aria-label="New account name" className="mt-0.5 block w-48 max-w-full rounded-md border bg-background px-2 py-1 text-sm text-foreground" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="for example Second" />
        </label>
        <Btn tone="soft" disabled={add.isPending || name.trim().length < 2 || key.length < 2}
          onClick={() => add.mutate({ name: name.trim(), profile: key }, { onSuccess: () => { toast({ title: `${name.trim()} added: now sign it in on the PC` }); setName(''); }, onError: fail })}>Add</Btn>
      </div>
      {key.length >= 2 ? <p className="mt-2 text-xs text-muted-foreground">Then, once, on the PC: <code className="rounded bg-muted px-1">node crew-daemon.mjs --login {key}</code> (in the crew-daemon folder), type /login in the window that opens and sign in to that Claude account.</p> : null}
    </section>
  );
}
