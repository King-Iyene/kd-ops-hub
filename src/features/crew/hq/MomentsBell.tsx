// The bell in the header: what happened that is worth a look, with a count of what is new since you last opened it.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { quietMinutesLeft, setQuiet } from '../quiet';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ago } from '../helpers';
import { autoChanges } from './autoLog';
import { useAccessRequests, useAutoApplied, useLatestRuns } from './hooks';
import type { Navigate } from './logic';
import { buildMoments, MOMENT_KIND_LABEL, unreadCount } from './moments';
import { momentsSeenStore } from './store';
import { Chip } from './ui';
import type { HqData } from './useHq';

export function MomentsBell({ data, onNavigate }: { data: HqData; onNavigate: Navigate }) {
  const auto = useAutoApplied();
  const access = useAccessRequests();
  const runs = useLatestRuns();
  const seen = useSyncExternalStore(momentsSeenStore.subscribe, momentsSeenStore.get, momentsSeenStore.get);
  const list = useMemo(() => buildMoments({ items: data.items, updates: data.updates, auto: autoChanges(auto.data), access: access.data ?? [], runs: runs.data ?? [] }), [data.items, data.updates, auto.data, access.data, runs.data]);
  const unread = unreadCount(list, seen);
  const [quiet, setQuietLeft] = useState(() => quietMinutesLeft());
  useEffect(() => { const f = () => setQuietLeft(quietMinutesLeft()); window.addEventListener('crew-quiet-changed', f); const t = window.setInterval(f, 30_000); return () => { window.removeEventListener('crew-quiet-changed', f); window.clearInterval(t); }; }, []);
  const markSeen = () => momentsSeenStore.set(Date.now());
  return (
    <Popover onOpenChange={(o) => { if (!o && unread > 0) markSeen(); }}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={unread ? `Moments, ${unread} new` : 'Moments'} className="hq-focus relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-input bg-background">
          <Bell className="h-4 w-4" aria-hidden />
          {unread ? <span className="hq-num absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-[hsl(var(--hq-risk))] px-1 text-center text-[10px] font-bold text-white">{unread > 9 ? '9+' : unread}</span> : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,24rem)] p-0">
        <div className="border-b border-border px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">Moments</div>
        {list.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nothing new. All quiet.</p> : (
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {list.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => onNavigate(m.view)} className="hq-focus flex w-full flex-col gap-1 px-3 py-2 text-left hover:bg-muted">
                  <span className="flex items-center gap-2"><Chip tone={m.kind === 'failed' ? 'risk' : m.kind === 'decision' ? 'warn' : 'neutral'}>{MOMENT_KIND_LABEL[m.kind]}</Chip>{Date.parse(m.at) > seen ? <span className="text-[10px] font-bold text-[hsl(var(--hq-signal))]">NEW</span> : null}<span className="ml-auto text-[11px] text-muted-foreground">{ago(m.at)}</span></span>
                  <span className="break-words text-sm">{m.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2 border-t border-border px-3 py-2 text-xs">
          <BellOff className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          {quiet ? <><span className="flex-1 text-muted-foreground">Quiet for {quiet} more min: no sounds or voices.</span><button type="button" onClick={() => setQuiet(null)} className="hq-focus rounded-md px-2 py-1 font-bold hover:bg-muted">Sound back on</button></>
            : <><span className="flex-1 text-muted-foreground">On a call? Silence sounds and voices.</span><button type="button" onClick={() => setQuiet(60)} className="hq-focus rounded-md px-2 py-1 font-bold hover:bg-muted">Quiet 1 hour</button></>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
