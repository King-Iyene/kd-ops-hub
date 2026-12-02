// Claude accounts: which Claude account the agents run on. You add an account by name (and the email you sign in with), press Sign in (Claude's own login page opens on
// the PC: you log in there with your email), and once the screen says Signed in you press Use this. Nothing secret is stored or shown here: an account is a name, an email
// address, a folder key and whether the PC reports it signed in. "Use this" is not possible until the account is signed in.
import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useAddClaudeAccount, useClaudeAccounts, useRemoveClaudeAccount, useRequestClaudeLogin, useUseClaudeAccount, type ClaudeAccount } from '../useCrew';
import { ago } from '../helpers';
import { Btn, Chip, Eyebrow } from './ui';

export const accountKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/^[^a-z]+/, '').slice(0, 24);

/** The PC reports every 30 seconds: no report for 2 minutes means the daemon is not running. */
const pcSeen = (a: ClaudeAccount) => !!a.checked_at && Date.now() - new Date(a.checked_at).getTime() < 120_000;

function StateChip({ a }: { a: ClaudeAccount }) {
  if (a.signed_in) return <Chip tone="signal">Signed in{a.signed_in_as ? ` as ${a.signed_in_as}` : ''}</Chip>;
  if (a.login_pending) return <Chip>Waiting for you to log in on the PC&hellip;</Chip>;
  return <Chip tone="risk">Not signed in</Chip>;
}

export function ClaudeAccountsCard() {
  const q = useClaudeAccounts();
  const add = useAddClaudeAccount();
  const remove = useRemoveClaudeAccount();
  const use = useUseClaudeAccount();
  const login = useRequestClaudeLogin();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);   // what the last button press did, in plain words (a toast can be missed)
  const key = accountKey(name);
  const accounts = q.data?.accounts ?? [];
  const active = q.data?.active ?? null;
  const activeAccount = accounts.find((a) => a.id === active);
  const fail = (e: unknown) => toast({ title: 'Not done', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
  return (
    <section className="space-y-[var(--hq-gap)]" aria-label="Claude accounts">
      <div className="hq-card hq-card-flat hq-pad">
      <Eyebrow>Claude accounts</Eyebrow>
      <p className="mt-1 text-sm">The agents run on the account chosen here, from the next task. Add an account, press <b>Sign in</b> (Claude&rsquo;s login opens on your PC: log in with your email), then <b>Use this</b>. No passwords or tokens are kept here.</p>
      {q.error ? <p role="alert" className="mt-2 text-xs text-destructive">Could not read the accounts.</p> : null}
      {activeAccount && !activeAccount.signed_in ? <p role="alert" className="mt-2 rounded-md bg-[hsl(var(--hq-risk)/0.12)] px-2 py-1 text-xs font-semibold text-[hsl(var(--hq-risk))]">{activeAccount.name} is chosen but is not signed in on the PC, so the agents are still on the PC&rsquo;s normal login. Press Sign in.</p> : null}
      </div>
      <div className="hq-card hq-card-flat hq-pad">
      <Eyebrow>In use now</Eyebrow>
      <label className="mt-2 block text-xs text-muted-foreground">Account the agents use
        <select aria-label="Account the agents use" className="hq-focus mt-1 block w-full max-w-sm rounded-lg border border-input bg-background px-3 py-2 text-sm font-semibold text-foreground" value={active ?? ''} disabled={use.isPending}
          onChange={(ev) => { const id = ev.target.value || null; use.mutate(id, { onSuccess: () => toast({ title: id ? `The agents will use ${accounts.find((x) => x.id === id)?.name ?? 'that account'} from the next task` : 'The agents are back on the PC’s normal login' }), onError: fail }); }}>
          <option value="">The PC’s normal login</option>
          {accounts.map((a) => <option key={a.id} value={a.id} disabled={!a.signed_in && active !== a.id}>{a.name}{a.signed_in ? '' : ' (not signed in: press Sign in)'}</option>)}
        </select>
      </label>
      <p className="mt-1 text-xs text-muted-foreground">If a login ever expires, the account shows Not signed in: press Sign in again and log in once more.</p>
      </div>
      <ul className="grid gap-3">
        <li className="hq-acct flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">The PC&rsquo;s normal login</span>
          {active === null ? <Chip tone="signal">In use</Chip> : <Btn tone="soft" disabled={use.isPending} onClick={() => use.mutate(null, { onError: fail })}>Use this</Btn>}
        </li>
        {accounts.map((a) => (
          <li key={a.id} className="hq-acct space-y-2 text-sm" data-active={active === a.id ? 'true' : undefined}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{a.name}</span>{a.email ? <span className="text-xs text-muted-foreground">{a.email}</span> : null}
              <StateChip a={a} />
              {active === a.id ? <Chip tone="signal">In use</Chip> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Btn tone="soft" disabled={login.isPending || !!a.login_pending} aria-label={`Sign in ${a.name}`}
                onClick={() => {
                  setNote({ ok: true, text: `Sending the sign-in request for ${a.name}…` });
                  login.mutate(a.id, {
                    onSuccess: () => { setNote({ ok: true, text: `Sent. Claude’s login page should open on your PC within about 30 seconds${a.email ? ` (log in with ${a.email})` : ''}. If it does not, the Crew daemon on the PC is not running the new version.` }); toast({ title: 'Look at your PC: Claude’s login page is opening' }); },
                    onError: (e) => { setNote({ ok: false, text: `Could not send the request: ${e instanceof Error ? e.message : String(e)}` }); fail(e); },
                  });
                }}>{a.signed_in ? 'Sign in again' : 'Sign in'}</Btn>
              {active !== a.id ? <Btn tone="soft" disabled={use.isPending || !a.signed_in} aria-label={`Use ${a.name}`} title={a.signed_in ? undefined : 'Sign this account in first'}
                onClick={() => use.mutate(a.id, { onSuccess: () => toast({ title: `The agents will use ${a.name} from the next task` }), onError: fail })}>Use this</Btn> : null}
              <Btn tone="ghost" disabled={remove.isPending} aria-label={`Remove ${a.name}`} onClick={() => remove.mutate(a.id, { onError: fail })}>Remove</Btn>
            </div>
            {a.login_pending && !pcSeen(a) ? <p className="text-xs text-muted-foreground">The PC has not answered yet: it must be on with the Crew daemon running (restart it after updating).</p> : null}
          </li>
        ))}
      </ul>
      {(q.data?.recent?.length ?? 0) > 0 ? (
        <details className="hq-fold">
          <summary>Last tasks and the account they ran on</summary>
          <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
            {q.data?.recent?.map((r, i) => <li key={`${r.agent}-${r.at}-${i}`}><span className="font-semibold text-foreground">{r.agent.split(' ')[0]}</span> on {r.account ? (accounts.find((x) => x.profile === r.account)?.name ?? r.account) : 'the PC’s normal login'} · {ago(r.at)}</li>)}
          </ul>
        </details>
      ) : null}
      {note ? <p role="status" className={note.ok ? 'mt-2 text-xs text-muted-foreground' : 'mt-2 text-xs font-semibold text-destructive'}>{note.text}</p> : null}
      <div className="hq-card hq-card-flat hq-pad">
      <Eyebrow>Add an account</Eyebrow>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="min-w-0 text-xs text-muted-foreground">New account name
          <input aria-label="New account name" className="mt-0.5 block w-44 max-w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="for example Second" />
        </label>
        <label className="min-w-0 text-xs text-muted-foreground">Email you sign in with (optional)
          <input aria-label="Email for the new account" type="email" className="mt-0.5 block w-56 max-w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        </label>
        <Btn tone="soft" disabled={add.isPending || name.trim().length < 2 || key.length < 2}
          onClick={() => add.mutate({ name: name.trim(), profile: key, email }, { onSuccess: () => { toast({ title: `${name.trim()} added: its sign-in opens on your PC` }); setNote({ ok: true, text: `${name.trim()} added. Claude’s login page should open on your PC within about 30 seconds: log in there.` }); setName(''); setEmail(''); }, onError: fail })}>Add</Btn>
      </div>
      </div>
    </section>
  );
}
