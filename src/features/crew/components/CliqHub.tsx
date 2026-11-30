import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import type { CliqConnection, CliqPostLogRow, CrewAgent, PostKindKey, StandingPermission } from '../crewDb';
import { ago, ALERTS_STAY_HOME, NO_FINANCE, standingSentence } from '../helpers';
import { useCliqConnections, useCliqPostLog, useCliqReadLog, useCrewAgents, useSendTestPost, useSetCliqConnection, useSetStandingPermission, useStandingKillAll, useStandingPermissions } from '../useCrew';

const KINDS: { key: PostKindKey; label: string }[] = [
  { key: 'tracking_followup', label: 'Tracking follow-ups' },
  { key: 'task_followup', label: 'Task follow-ups' },
  { key: 'announcement', label: 'Announcements' },
];
const KIND_WORD: Record<string, string> = { tracking_followup: 'tracking follow-up', announcement: 'announcement', task_followup: 'task follow-up', test: 'test post' };
const STATUS_TEXT: Record<CliqPostLogRow['status'], string> = { sent: 'Posted', failed: 'Could not post', refused: 'Refused by the rules', reserved: 'Posting' };

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const usable = (c: CliqConnection) => c.config.mode === 'api' && !!c.config.channel;

/** PART 1: which Zoho Cliq connection the team agents post through, whether it is signed in, and who the posts come from. */
function Connection({ connections, current, anyRows }: { connections: CliqConnection[]; current: string; anyRows: boolean }) {
  const { toast } = useToast();
  const save = useSetCliqConnection();
  const channels = connections.filter(usable);
  const [choice, setChoice] = useState(current);
  useEffect(() => { setChoice(current); }, [current]);
  const chosen = channels.find((c) => c.id === choice);
  const connected = !!chosen && chosen.status === 'connected';
  return (
    <section className="rounded-md border p-3" aria-label="Connection">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="text-sm font-medium">1. Connection</div>
        {chosen ? <span data-testid="connection-status" className={`rounded-full border px-2 py-0.5 text-xs ${connected ? '' : 'border-destructive text-destructive'}`}>{connected ? 'Connected' : `Not connected (${chosen.status ?? 'unknown'})`}</span> : null}
      </div>
      <label className="block text-xs font-medium">
        Zoho Cliq connection
        <select value={choice} onChange={(e) => setChoice(e.target.value)} className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm">
          <option value="">Choose the connection…</option>
          {channels.map((c) => <option key={c.id} value={c.id}>{c.name} (#{c.config.channel})</option>)}
        </select>
      </label>
      {chosen ? (
        <p className="mt-2 text-xs" data-testid="posts-as">Posts go out from the Zoho account signed in on &ldquo;{chosen.name}&rdquo;, in #{chosen.config.channel}. Each one starts with &ldquo;Sent via KDOffice&rdquo;, so the team does not think the person whose Zoho account is used wrote it.</p>
      ) : <p className="mt-2 text-xs text-muted-foreground">Choose the connection the team agents post through. Only connections that sign in with Zoho and have a channel are listed.</p>}
      {chosen && !connected && (
        <p role="alert" className="mt-2 text-xs text-destructive">This connection is not signed in. Open <a className="underline" href="/agent/connections">Agent &gt; Connections</a> and press Reconnect to Zoho, or the posts will fail.</p>
      )}
      <div className="mt-3">
        <Button size="sm" disabled={choice === '' || choice === current || save.isPending || !anyRows} onClick={() => save.mutate(choice, {
          onSuccess: () => toast({ title: 'Saved: the team agents post through this connection' }),
          onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
        })}>Use this connection</Button>
      </div>
    </section>
  );
}

function AgentCard({ perm, agent, connection, log }: { perm: StandingPermission; agent: CrewAgent | undefined; connection: CliqConnection | undefined; log: CliqPostLogRow[] }) {
  const { toast } = useToast();
  const save = useSetStandingPermission();
  const test = useSendTestPost();
  const [enabled, setEnabled] = useState(perm.enabled);
  const [max, setMax] = useState(String(perm.max_posts_per_day));
  const [kinds, setKinds] = useState<PostKindKey[]>(perm.allowed_kinds);
  // When the saved permission changes (a save, or the kill switch), the card shows what is now true.
  useEffect(() => { setEnabled(perm.enabled); setMax(String(perm.max_posts_per_day)); setKinds(perm.allowed_kinds); }, [perm.enabled, perm.max_posts_per_day, perm.allowed_kinds]);

  const first = agent ? firstName(agent.name) : 'This agent';
  const channel = connection?.config.channel ?? null;
  const cap = Number(max);
  const capOk = Number.isInteger(cap) && cap >= 1 && cap <= 20;
  const connId = connection?.id ?? perm.connection_id ?? null;
  const valid = capOk && kinds.length > 0 && (!enabled || connId !== null);
  const dirty = enabled !== perm.enabled || cap !== perm.max_posts_per_day || [...kinds].sort().join() !== [...perm.allowed_kinds].sort().join();
  const canTest = perm.enabled && !dirty && !!connection;
  const toggleKind = (k: PostKindKey) => setKinds((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  const mine = log.filter((r) => r.agent_id === perm.agent_id).slice(0, 5);

  return (
    <div className="rounded-md border p-3" data-testid={`agent-card-${perm.agent_id}`}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{agent ? `${agent.name}, ${agent.title}` : 'An agent'}</div>
          <div className="text-xs text-muted-foreground">{perm.enabled ? 'On: they may post as set below.' : `Off: ${first} cannot post anything.`}</div>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} aria-label={`Allow ${first} to post in Cliq`} />
          Allowed
        </label>
      </div>
      <p className="mb-2 text-xs" data-testid="standing-sentence">{standingSentence({ first, channel, max: capOk ? cap : perm.max_posts_per_day, kinds })}</p>
      <p className="mb-3 text-xs font-medium" data-testid="no-finance">{NO_FINANCE}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-xs font-medium">Channel<div className="mt-1 flex h-9 items-center rounded-md border bg-muted/40 px-2 text-sm font-normal">{channel ? `#${channel}` : 'Set in part 1'}</div></div>
        <label className="block text-xs font-medium">
          Most posts a day (1 to 20)
          <input type="number" min={1} max={20} value={max} onChange={(e) => setMax(e.target.value)} aria-invalid={!capOk} className="mt-1 h-9 w-full rounded-md border bg-background px-2 text-sm" />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-4">
        {KINDS.map((k) => (
          <label key={k.key} className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={kinds.includes(k.key)} onChange={() => toggleKind(k.key)} />{k.label}
          </label>
        ))}
      </div>
      {!capOk && <p role="alert" className="mt-2 text-xs text-destructive">The daily limit is a whole number from 1 to 20.</p>}
      {kinds.length === 0 && <p role="alert" className="mt-2 text-xs text-destructive">Choose at least one kind of post.</p>}
      {enabled && connId === null && <p role="alert" className="mt-2 text-xs text-destructive">Choose the connection in part 1 first.</p>}
      <p className="mt-2 text-xs text-muted-foreground">Fixed rules, whatever is switched on: 700 characters at most; no links except kdsquares.com; no emails, phone or account numbers or secrets; one tracking reminder per person per day; people are tagged only if they have a Cliq id in Agent &gt; Settings &gt; Team.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" disabled={!valid || !dirty || save.isPending} onClick={() => save.mutate({ agent: perm.agent_id, connection: connId, enabled, max: cap, kinds }, {
          onSuccess: () => toast({ title: enabled ? `Saved: ${first} may post in Cliq as set` : `Saved: ${first} cannot post in Cliq` }),
          onError: (e) => toast({ title: 'Not saved', description: e.message, variant: 'destructive' }),
        })}>Save</Button>
        <Button size="sm" variant="outline" disabled={!canTest || test.isPending} title={canTest ? undefined : 'Switch the permission on and save first'} onClick={() => test.mutate(perm.agent_id, {
          onSuccess: (r) => (r.ok ? toast({ title: `Test post sent to #${channel ?? ''}`, description: 'It is marked as a test and nobody has to do anything.' }) : toast({ title: 'No test post sent', description: r.error, variant: 'destructive' })),
          onError: (e) => toast({ title: 'No test post sent', description: e.message, variant: 'destructive' }),
        })}>Send a test post</Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">A test is one clearly marked line from {first}, sent the same way as a real post. At most 3 an hour.</p>
      <div className="mt-3 text-xs font-medium">Last posts</div>
      {mine.length === 0 ? <p className="mt-1 text-xs text-muted-foreground">Nothing yet.</p> : (
        <ul className="mt-2 space-y-2" aria-label={`Last posts by ${first}`}>
          {mine.map((r) => (
            <li key={r.id} className="rounded-md border p-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
                <span>{KIND_WORD[r.kind] ?? r.kind}</span>
                <span className={r.status === 'sent' || r.status === 'reserved' ? '' : 'text-destructive'}>{STATUS_TEXT[r.status]}</span>
                <span>{ago(r.created_at)}</span>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{r.body}</p>
              {r.tagged.length > 0 && <p className="mt-1 text-muted-foreground">Named: {r.tagged.map((t) => (t.tagged ? t.name : `${t.name} (no Cliq id: plain name)`)).join(', ')}</p>}
              {r.error && <p className="mt-1 text-destructive">{r.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AddAgent({ agents, connection }: { agents: CrewAgent[]; connection: string | null }) {
  const { toast } = useToast();
  const save = useSetStandingPermission();
  const [pick, setPick] = useState('');
  if (agents.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="block text-xs font-medium">
        Add an agent
        <select value={pick} onChange={(e) => setPick(e.target.value)} className="mt-1 h-9 w-56 rounded-md border bg-background px-2 text-sm">
          <option value="">Choose an agent…</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{a.name}, {a.title}</option>)}
        </select>
      </label>
      <Button size="sm" variant="outline" disabled={pick === '' || save.isPending} onClick={() => save.mutate({ agent: pick, connection, enabled: false, max: 3, kinds: ['announcement'] }, {
        onSuccess: () => { setPick(''); toast({ title: 'Added, switched off: set it up and switch it on when you are ready' }); },
        onError: (e) => toast({ title: 'Not added', description: e.message, variant: 'destructive' }),
      })}>Add</Button>
    </div>
  );
}

/**
 * Cliq in Crew: the connection the team agents post through, and what each of them may post (Henry and Margaret to begin with).
 * Everything is off until you switch it on; the kill switch turns every agent off at once. Your own alerts and approvals never go to Cliq.
 */
export function CliqHub() {
  const { toast } = useToast();
  const perms = useStandingPermissions();
  const agents = useCrewAgents();
  const connections = useCliqConnections();
  const log = useCliqPostLog();
  const reads = useCliqReadLog();
  const kill = useStandingKillAll();
  const byId = new Map((agents.data ?? []).map((a) => [a.id, a]));
  const rows = perms.data ?? [];
  const conns = connections.data ?? [];
  const anyOn = rows.some((p) => p.enabled);
  // The one connection the permissions share ('' when none is chosen yet, or they differ).
  const ids = new Set(rows.map((p) => p.connection_id).filter((x): x is string => !!x));
  const current = ids.size === 1 && rows.every((p) => !!p.connection_id) ? [...ids][0] : '';
  const connection = conns.find((c) => c.id === current && usable(c));
  const withRow = new Set(rows.map((r) => r.agent_id));
  const addable = (agents.data ?? []).filter((a) => a.active && !withRow.has(a.id));
  // Nothing here for anyone who is not the owner (the database returns no rows): the page stays quiet.
  if (perms.isLoading || perms.isError) return null;

  return (
    <div className="rounded-lg border bg-card p-4" data-testid="cliq-hub">
      <div className="mb-1 text-sm font-medium">Cliq</div>
      <p className="mb-3 text-xs text-muted-foreground" data-testid="alerts-stay-home">{ALERTS_STAY_HOME}</p>
      <div className="space-y-4">
        <Connection connections={conns} current={current} anyRows={rows.length > 0} />
        <section aria-label="Team posting">
          <div className="mb-1 flex items-start justify-between gap-3">
            <div className="text-sm font-medium">2. Team posting</div>
            <Button size="sm" variant="destructive" disabled={!anyOn || kill.isPending} onClick={() => kill.mutate(undefined, {
              onSuccess: (n) => toast({ title: `Switched off: ${typeof n === 'number' ? n : 'all'} agent${n === 1 ? '' : 's'}` }),
              onError: (e) => toast({ title: 'Could not switch off', description: e.message, variant: 'destructive' }),
            })}>Switch everything off now</Button>
          </div>
          <p className="mb-3 text-xs text-muted-foreground">These agents may post to the team on their own, inside strict limits you set, so you do not have to approve each message. Nothing is on until you switch it on.</p>
          {rows.length === 0 ? <p className="text-xs text-muted-foreground">No agent may post in Cliq yet.</p> : (
            <div className="space-y-3">{rows.map((p) => <AgentCard key={p.id} perm={p} agent={byId.get(p.agent_id)} connection={connection} log={log.data ?? []} />)}</div>
          )}
          <AddAgent agents={addable} connection={current || null} />
          <div className="mt-4 text-xs font-medium">Channel reads (read-only)</div>
          {(reads.data ?? []).length === 0 ? <p className="mt-1 text-xs text-muted-foreground">Nothing read yet. An agent with an enabled permission may look at the last replies in its channel, at most 6 times an hour.</p> : (
            <ul className="mt-2 space-y-1" aria-label="Times agents read the channel">
              {(reads.data ?? []).map((r) => (
                <li key={r.id} className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{byId.has(r.agent_id) ? firstName(byId.get(r.agent_id)!.name) : 'Agent'}</span>{' '}
                  {r.status === 'ok' ? `read ${r.message_count} message${r.message_count === 1 ? '' : 's'} in #${r.channel ?? '?'}` : r.status === 'refused' ? `was refused: ${r.error ?? ''}` : r.status === 'failed' ? `could not read #${r.channel ?? '?'}: ${r.error ?? ''}` : 'is reading'} · {ago(r.created_at)}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
