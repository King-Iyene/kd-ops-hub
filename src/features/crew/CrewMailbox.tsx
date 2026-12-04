import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, ChevronRight, Mail } from 'lucide-react';
import './hq/hqlayer.css';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useCrewSettings } from './useCrew';
import { useHqActions } from './hq/actions';
import { DecisionCard } from './hq/DecisionCard';
import { resolveSelection, stepIndex } from './hq/logic';
import { usePausedIds } from './hq/pause';
import { QuickTell } from './hq/QuickTell';
import { SentReceipts } from './hq/Receipts';
import { UpdateCard } from './hq/UpdateCard';
import { WithAgentGroup } from './hq/WithAgentGroup';
import { RetiredGroup } from './hq/RetiredGroup';
import { LimitBanner } from './hq/LimitsCard';
import { Btn, EmptyState, ErrorState, Face, Kbd, LoadingRows } from './hq/ui';
import { useHqAttention, useHqData } from './hq/useHq';
import './hq/hq.css';

export const OPEN_MAILBOX = 'crew-open-mailbox';

/** Opens the Command Center from anywhere (a pop-up, a link, the mailbox in the office), optionally on one message. */
export function openMailbox(messageId?: string) { window.dispatchEvent(new CustomEvent(OPEN_MAILBOX, { detail: { id: messageId ?? null } })); }

/**
 * The quick inbox: the same decision stack as Crew HQ (same cards, same wording), one decision at a time, plus the unread updates. For the full
 * picture (work board, agents, meetings, memory) it opens Crew HQ.
 */
function QuickInbox({ open, onOpenChange, focusId }: { open: boolean; onOpenChange: (o: boolean) => void; focusId: string | null }) {
  const navigate = useNavigate();
  const data = useHqData();
  const actions = useHqActions(data.agents);
  const paused = usePausedIds();
  const [selected, setSelected] = useState<string | null>(null);
  const [showAllUpdates, setShowAllUpdates] = useState(false);

  // a message opened from a pop-up is the one shown first
  useEffect(() => { if (open && focusId) setSelected(focusId); }, [open, focusId]);

  const ids = useMemo(() => data.items.map((i) => i.id), [data.items]);
  const sel = resolveSelection(ids, selected, 0);
  useEffect(() => { if (sel.id !== selected) setSelected(sel.id); }, [sel.id, selected]);
  const item = sel.index >= 0 ? data.items[sel.index] : undefined;
  const total = data.items.length;
  const step = (dir: 1 | -1) => { const i = stepIndex(sel.index, dir, total); if (i >= 0) setSelected(ids[i]); };
  const workingNow = data.agents.filter((a) => a.status === 'working' || a.status === 'thinking');
  const busy = workingNow.length;
  const openHq = (qs = '') => { onOpenChange(false); navigate('/crew' + qs); };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" overlayClassName="bg-transparent backdrop-blur-none" className="crew-hq hq-lb hq-cc flex w-full flex-col gap-0 border-l p-0 sm:max-w-xl">
        <SheetHeader className="hq-cc-head space-y-3 border-b p-4 text-left">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div className="min-w-0"><SheetTitle>Command Center</SheetTitle><SheetDescription>{total + data.updates.length === 0 ? 'Nothing needs you right now.' : total ? `${total} ${total === 1 ? 'thing needs' : 'things need'} you` : `${data.updates.length} to read`}</SheetDescription></div>
            <Btn tone="soft" onClick={() => openHq()}>Open Crew HQ<ArrowUpRight className="h-4 w-4" /></Btn>
          </div>
          <LimitBanner onOpen={() => openHq('?view=agents&sub=usage')} />
          <div className="hq-strip">
            <span className="hq-strip-item"><span className="hq-dot" data-tone={data.proposalsWaiting + data.ordersChallenged ? 'risk' : 'ok'} aria-hidden /><span className="hq-num font-semibold">{data.proposalsWaiting + data.ordersChallenged}</span><span className="text-muted-foreground">decisions</span></span>
            <span className="hq-strip-item"><span className="hq-dot" data-tone={data.questionsOpen ? 'warn' : 'ok'} aria-hidden /><span className="hq-num font-semibold">{data.questionsOpen}</span><span className="text-muted-foreground">questions</span></span>
            <span className="hq-strip-item"><span className="hq-dot" data-tone={busy ? 'signal' : undefined} aria-hidden /><span className="hq-num font-semibold">{busy}</span><span className="text-muted-foreground">working</span></span>
          </div>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <SentReceipts byId={data.byId} paused={paused} limit={2} />
          {data.error ? <ErrorState message={data.error} /> : null}
          {data.loading ? <LoadingRows rows={2} label="Loading your inbox" /> : null}
          {!data.loading && !data.error && total === 0 ? <EmptyState compact title="All clear">Decisions and answers land here.</EmptyState> : null}

          {item ? (
            <section aria-label="Needs your decision" className="space-y-3">
              <p className="hq-eyebrow hq-kind" data-kind="decide">Needs your decision</p>
              <div className="flex items-center gap-2">
                <Btn tone="soft" aria-label="Previous decision" disabled={total < 2} onClick={() => step(-1)}><ChevronLeft className="h-4 w-4" /></Btn>
                <div className="min-w-0 flex-1"><p className="hq-num text-xs font-bold" aria-live="polite">Decision {sel.index + 1} of {total}</p>
                  <div role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={sel.index + 1} aria-label="Position in the stack" className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-[hsl(var(--hq-signal))] transition-[width] duration-300" style={{ width: `${((sel.index + 1) / total) * 100}%` }} /></div>
                </div>
                <Btn tone="soft" aria-label="Next decision" disabled={total < 2} onClick={() => step(1)}><ChevronRight className="h-4 w-4" /></Btn>
              </div>
              <DecisionCard key={item.id} item={item} byId={data.byId} actions={actions} paused={paused} stateOf={data.stateOf} challengeOf={data.challengeOf} />
              <p className="hidden text-center text-xs text-muted-foreground md:block">Single-key shortcuts (<Kbd>J</Kbd> <Kbd>K</Kbd> <Kbd>A</Kbd> <Kbd>R</Kbd>) work in Crew HQ.</p>
            </section>
          ) : null}

          <WithAgentGroup data={data} actions={actions} paused={paused} />
          <RetiredGroup data={data} actions={actions} />

          {workingNow.length ? (
            <section aria-label="Working now" className="space-y-2">
              <p className="hq-eyebrow hq-kind" data-kind="working">Working now</p>
              <ul className="hq-roster">
                {workingNow.map((a) => (
                  <li key={a.id}><button type="button" data-status={a.status} onClick={() => openHq(`?view=agents&agent=${a.id}`)} className="hq-roster-row hq-focus"><Face agent={a} size={28} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{a.name.split(' ')[0]}</span><span className="block truncate text-xs text-muted-foreground">{a.activity || 'Working'}</span></span></button></li>
                ))}
              </ul>
            </section>
          ) : null}

          {data.updates.length ? (
            <section className="space-y-2">
              <div className="flex items-center justify-between"><p className="hq-eyebrow hq-kind" data-kind="updates">Updates ({data.updates.length})</p>{data.updates.length > 1 ? <Btn tone="soft" className="min-h-8 px-3 py-1 text-xs" onClick={() => actions.markUpdateRead(data.updates.map((m) => m.id))}>Got it on all</Btn> : null}</div>
              <ul className="space-y-2">
                {data.updates.slice(0, showAllUpdates ? 30 : 3).map((m) => <UpdateCard key={m.id} m={m} data={data} actions={actions} paused={paused} focus={m.id === focusId} />)}
              </ul>
              {data.updates.length > 3 && !showAllUpdates ? <Btn tone="soft" className="w-full" onClick={() => setShowAllUpdates(true)}>Show all {data.updates.length}</Btn> : null}
            </section>
          ) : null}
        </div>
        <div className="border-t p-3"><QuickTell agents={data.agents} actions={actions} /></div>
      </SheetContent>
    </Sheet>
  );
}

/**
 * The owner's Command Center: the envelope in the top bar and a standing button show how much waits for you; open it for the quick inbox. Nobody else
 * sees it: it is only shown to the owner, and the database returns nothing to anyone else. `headless` keeps the panel, the standing button and the F key
 * working where the top bar is hidden (the full-screen office in the desktop app).
 */
function Mailbox({ headless }: { headless: boolean }) {
  const attention = useHqAttention(true);
  const [open, setOpen] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const count = attention.total;

  useEffect(() => {
    const h = (e: Event) => { setFocusId((e as CustomEvent<{ id: string | null }>).detail?.id ?? null); setOpen(true); };
    window.addEventListener(OPEN_MAILBOX, h);
    return () => window.removeEventListener(OPEN_MAILBOX, h);
  }, []);

  return (
    <>
      {headless ? null : (
        <button type="button" onClick={() => { setFocusId(null); setOpen(true); }} aria-label={`Command Center, ${count} waiting`} title="Command Center: what your executives need from you"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30 transition hover:bg-primary/25">
          <Mail className="h-5 w-5" />
          {count > 0 ? <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{count > 99 ? '99+' : count}</span> : null}
        </button>
      )}
      {headless ? (
        // the full-screen office has no top bar: the envelope sits at the top, just left of the sky (weather) pill, with the number of things waiting for you
        <button type="button" onClick={() => { setFocusId(null); setOpen(true); }} aria-label={`Open the Command Center, ${count} waiting`} title="Command Center: what your executives need from you"
          className={cn('crew-hq hq-focus fixed right-[11.5rem] top-3 z-40 flex h-8 w-8 items-center justify-center rounded-lg border transition',
            count > 0 ? 'hq-signal-btn border-transparent' : 'border-border bg-card text-foreground hover:bg-muted')}>
          <Mail className="h-4 w-4" />
          {count > 0 ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{count > 99 ? '99+' : count}</span> : null}
        </button>
      ) : null}
      <QuickInbox open={open} onOpenChange={(o) => { setOpen(o); if (!o) setFocusId(null); }} focusId={focusId} />
    </>
  );
}

/** Only the owner gets it: the button is not even rendered for anyone else, and it makes no requests for them. */
export function CrewMailbox({ headless = false }: { headless?: boolean } = {}) {
  const me = useAuthStore((s) => s.profile);
  if (me?.role !== 'super_admin') return null;
  return <OwnerGate meId={me.id} headless={headless} />;
}

function OwnerGate({ meId, headless }: { meId: string; headless: boolean }) {
  const settings = useCrewSettings();
  if (settings.data?.owner_profile_id !== meId) return null;
  return <Mailbox headless={headless} />;
}
