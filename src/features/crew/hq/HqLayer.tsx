// Crew HQ as a layer on the live office (concept 40, Overlay): the agents' office stays the page, and the HQ is glass over it.
// Home = four corner compass items, a decisions dock, a work dock, a meetings dock, the evening brief and the status lights.
// Any compass item other than Today opens that screen as a large glass sheet over a dimmed office; Esc or Close goes back to the office.
// The section, sub-view, open profile and focused decision live in the address (?view=&sub=&agent=&focus=), as they did before.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type { CrewAgent } from '../crewDb';
import { ago } from '../helpers';
import { useCrewMeetings, useCrewOrders } from '../useCrew';
import { useHqActions } from './actions';
import { AgentDrawer } from './AgentDrawer';
import { AgentsView, type AgentsSub } from './AgentsView';
import { CommandBar, type CommandBarHandle } from './CommandBar';
import { DaemonBanner } from './DaemonBanner';
import { DecisionsView } from './DecisionsView';
import { LimitBanner } from './LimitsCard';
import { isView, type HqView, type Navigate } from './logic';
import { MeetingsView, type MeetingsSub } from './MeetingsView';
import { MemoryView, type MemorySub } from './MemoryView';
import { MomentsBell } from './MomentsBell';
import { SettingsView, SETTINGS_SUBS } from './SettingsView';
import { StatusLights } from './StatusLights';
import { TodayView } from './TodayView';
import { useHqData, type HqData } from './useHq';
import { WorkView, type WorkSub } from './WorkView';
import { Face } from './ui';
import { VoicePlayer } from './VoicePlayer';
import './hq.css';
import './hqlayer.css';

const WORK_SUBS: WorkSub[] = ['board', 'orders', 'ideas', 'handoffs', 'flow', 'replay', 'claudecode', 'schedules'];
const WORK_LABEL: Record<WorkSub, string> = { board: 'Board', orders: 'Orders', ideas: 'Ideas', handoffs: 'Hand-offs', flow: 'Flow', replay: 'Replay', claudecode: 'Claude Code', schedules: 'Schedules' };
const AGENT_SUBS: AgentsSub[] = ['team', 'usage'];
const MEET_SUBS: MeetingsSub[] = ['meetings', 'channel', 'messages'];
const MEMORY_SUBS: MemorySub[] = ['week', 'brain', 'check', 'sheets', 'review'];
const TITLE: Record<HqView, string> = { today: 'Today', decisions: 'Decisions', work: 'Work', agents: 'Agents', meetings: 'Meetings', memory: 'Memory', settings: 'Settings' };
const pick = <T extends string>(v: string | null, all: readonly T[], fallback: T): T => (all as readonly string[]).includes(v ?? '') ? (v as T) : fallback;
const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, t.lastIndexOf(' ', n) > n * 0.6 ? t.lastIndexOf(' ', n) : n) + '…' : t; };

/** The compass: where each section sits in a corner of the office. Replay has its own place because it is the one people ask for by name. */
const CORNERS: { pos: string; items: { code: string; label: string; go: [HqView, string?] }[] }[] = [
  { pos: 'nw', items: [{ code: 'NW1', label: 'Today', go: ['today'] }, { code: 'NW2', label: 'Decisions', go: ['decisions'] }] },
  { pos: 'ne', items: [{ code: 'NE1', label: 'Work', go: ['work'] }, { code: 'NE2', label: 'Replay', go: ['work', 'replay'] }, { code: 'NE3', label: 'Agents', go: ['agents'] }] },
  { pos: 'sw', items: [{ code: 'SW1', label: 'Meetings', go: ['meetings'] }, { code: 'SW2', label: 'Memory', go: ['memory'] }] },
  { pos: 'se', items: [{ code: 'SE', label: 'Settings', go: ['settings'] }] },
];

function decisionLine(i: HqData['items'][number]): { title: string; kind: string; agentId: string | null; at: string } {
  if (i.kind === 'proposal') return { title: i.proposal.summary, kind: i.proposal.risk === 'high' ? 'High risk' : 'Approval', agentId: i.proposal.agent_id, at: i.proposal.created_at };
  if (i.kind === 'question') return { title: i.message.body, kind: 'Question for you', agentId: i.message.from_agent, at: i.message.created_at };
  return { title: i.order.challenge || i.order.text, kind: 'Order challenged', agentId: i.order.agent_id, at: i.order.created_at };
}

/** The title bar of a dock: click to roll the dock up to just this bar, or down again. */
function FoldBtn({ k, fold, onToggle, children }: { k: string; fold: Record<string, boolean>; onToggle: (k: string) => void; children: ReactNode }) {
  return (
    <button type="button" className="hql-fold hql-focus" aria-expanded={!fold[k]} onClick={() => onToggle(k)} title={fold[k] ? 'Roll down' : 'Roll up'}>{children}<i aria-hidden>{fold[k] ? '▾' : '▴'}</i></button>
  );
}

export function HqLayer() {
  const [sp, setSp] = useSearchParams();
  const goTo = useNavigate();
  const view: HqView = isView(sp.get('view')) ? (sp.get('view') as HqView) : 'today';
  const sub = sp.get('sub');
  const agentId = sp.get('agent');
  const focus = sp.get('focus');
  const topic = sp.get('topic') ?? undefined;
  const bar = useRef<CommandBarHandle>(null);
  const data = useHqData();
  const actions = useHqActions(data.agents);
  const meetings = useCrewMeetings(true);
  const orders = useCrewOrders();
  const live = (meetings.data ?? []).filter((m) => m.status !== 'closed');
  const sheetOpen = view !== 'today' || sub === 'full';

  const navigate: Navigate = useCallback((v, o) => {
    const n = new URLSearchParams();
    n.set('view', v);
    if (o?.sub) n.set('sub', o.sub);
    if (o?.focus) n.set('focus', o.focus);
    if (o?.topic) n.set('topic', o.topic);
    setSp(n);
  }, [setSp]);
  const openAgent = useCallback((a: CrewAgent, tab?: 'messages') => {
    setSp((prev) => { const n = new URLSearchParams(prev); n.set('agent', a.id); if (tab) n.set('atab', tab); else n.delete('atab'); return n; });
  }, [setSp]);
  const closeAgent = useCallback(() => setSp((prev) => { const n = new URLSearchParams(prev); n.delete('agent'); n.delete('atab'); return n; }, { replace: true }), [setSp]);
  const home = useCallback(() => navigate('today'), [navigate]);

  // Esc closes the sheet (unless a dialog or the profile is open, which close themselves first)
  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || agentId) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input,textarea,select,[role="dialog"],[role="menu"],[role="listbox"]')) return;
      home();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen, agentId, home]);

  const badge = (v: HqView): number => (v === 'decisions' ? data.items.length : v === 'meetings' ? live.length : 0);
  const workSub = pick(sub, WORK_SUBS, 'board');

  const body = useMemo(() => {
    switch (view) {
      case 'today': return <TodayView data={data} onNavigate={navigate} onOpenAgent={openAgent} />;
      case 'decisions': return <DecisionsView focusId={focus} initialSub={sub === 'history' ? 'history' : undefined} onNavigate={navigate} />;
      case 'work': return <WorkView tabs={false} data={data} sub={workSub} onSub={(s) => navigate('work', { sub: s })} onNavigate={navigate} />;
      case 'agents': return <AgentsView data={data} onOpen={openAgent} sub={pick(sub, AGENT_SUBS, 'team')} onSub={(s) => navigate('agents', { sub: s })} />;
      case 'meetings': return <MeetingsView topic={topic} sub={pick(sub, MEET_SUBS, 'meetings')} onSub={(s) => navigate('meetings', { sub: s })} />;
      case 'memory': return <MemoryView data={data} sub={pick(sub, MEMORY_SUBS, 'week')} onSub={(s) => navigate('memory', { sub: s })} onOpenAgent={openAgent} />;
      default: return <SettingsView data={data} sub={pick(sub, SETTINGS_SUBS, 'computer')} onSub={(s) => navigate('settings', { sub: s })} />;
    }
  }, [view, data, navigate, openAgent, focus, sub, topic, workSub]);

  // the evening brief: the newest brief to the owner, one line over the office
  const brief = useMemo(() => [...data.messages].filter((m) => m.kind === 'brief' && m.to_owner && m.from_agent).sort((a, b) => b.created_at.localeCompare(a.created_at))[0], [data.messages]);
  const briefBy = brief?.from_agent ? data.byId.get(brief.from_agent) : undefined;
  const openOrders = (orders.data ?? []).filter((o) => o.status === 'given' || o.status === 'accepted' || o.status === 'challenged').slice(0, 4);
  const stack = data.items.slice(0, 4);
  const [stackAt, setStackAt] = useState(0);
  // each dock can be rolled up to just its title bar; the choice is remembered on this device
  const [fold, setFold] = useState<Record<string, boolean>>(() => { try { return JSON.parse(localStorage.getItem('hql-fold') || '{}'); } catch { return {}; } });
  const toggleFold = (k: string) => setFold((f) => { const n = { ...f, [k]: !f[k] }; try { localStorage.setItem('hql-fold', JSON.stringify(n)); } catch { /* private mode */ } return n; });

  return (
    <div className="hql" data-sheet={sheetOpen ? 'open' : 'closed'}>
      {/* the office shows through a cool green-black wash with a faint grid and a vignette, so the glass reads */}
      <div className="hql-tint" aria-hidden /><div className="hql-grid" aria-hidden /><div className="hql-vig" aria-hidden />
      <p className="sr-only" role="status" aria-live="polite">{data.items.length} decision{data.items.length === 1 ? '' : 's'} waiting for you{live.length ? `, ${live.length} meeting${live.length === 1 ? '' : 's'} live` : ''}</p>

      {/* the way back: close the open screen to see the office, or go to the full office page */}
      <div className="hql-office">
        {sheetOpen ? <button type="button" className="hql-focus" onClick={() => setSp(new URLSearchParams())}>◀ Office</button> : null}
        <button type="button" className="hql-focus" onClick={() => goTo('/office')}>Full office ↗</button>
      </div>

      {/* corner compass */}
      {CORNERS.map((c) => (
        <nav key={c.pos} aria-label={`Crew HQ ${c.pos}`} className={`hql-cp hql-cp-${c.pos}`}>
          {c.items.map((it) => {
            const [v, s] = it.go;
            const on = v === 'today' ? view === 'today' && sub !== 'full' : view === v && (s ? sub === s : sub !== 'replay');
            const count = badge(v);
            return (
              <button key={it.code} type="button" aria-current={on ? 'page' : undefined} onClick={() => navigate(v, s ? { sub: s } : undefined)} className="hql-focus">
                <b>{it.code}</b>{it.label}{count && !s ? <i>{count > 99 ? '99+' : count}</i> : null}
              </button>
            );
          })}
        </nav>
      ))}

      {/* the lights and the command bar, in the top middle */}
      <div className="hql-top">
        <div className="hql-gl hql-brief" data-fold={fold.brief ? '1' : undefined}>
          <button type="button" className="hql-fold-brief hql-focus" aria-expanded={!fold.brief} onClick={() => toggleFold('brief')} title={fold.brief ? 'Roll down the brief' : 'Roll up the brief'}>Brief {fold.brief ? '▾' : '▴'}</button>
          {brief && briefBy ? (<>
            <button type="button" className="hql-focus" onClick={() => navigate('today', { sub: 'full' })} aria-label={`Open ${briefBy.name.split(' ')[0]}'s brief`}>
              <small>{briefBy.name.split(' ')[0]} · brief · {ago(brief.created_at)}</small>
              <p>{clip(brief.body, 150)}</p>
            </button>
            <VoicePlayer id={brief.id} text={brief.body} slug={briefBy.slug} name={briefBy.name} variant="compact" />
            <button type="button" className="hql-reply hql-focus" onClick={() => navigate('today', { sub: 'full' })}>Reply</button>
          </>) : <div><small>Brief</small><p>No brief yet today.</p></div>}
        </div>
        <div className="hql-tools">
          <CommandBar ref={bar} agents={data.agents} decisions={data.items} messages={data.messages} actions={actions} onNavigate={navigate} onOpenAgent={openAgent} />
          <MomentsBell data={data} onNavigate={navigate} />
        </div>
      </div>

      {/* home docks (hidden while a sheet is open, so the office is not buried) */}
      <aside className="hql-gl hql-dock hql-left" data-fold={fold.left ? '1' : undefined} aria-label="Decisions waiting">
        <h2><FoldBtn fold={fold} onToggle={toggleFold} k="left"><span>Decisions waiting</span><b>{data.items.length}</b></FoldBtn></h2>
        {stack.length === 0 ? <p className="hql-empty">Nothing needs you right now.</p> : (
          (() => {
            const i = stack[Math.min(stackAt, stack.length - 1)];
            const d = decisionLine(i);
            const a = d.agentId ? data.byId.get(d.agentId) : undefined;
            return (
              <div className="hql-stack" onKeyDown={(e) => { if (e.key === 'Tab' && !e.shiftKey && stack.length > 1 && stackAt < stack.length - 1) { e.preventDefault(); setStackAt(stackAt + 1); } }}>
                <button type="button" className="hql-focus hql-stack-card" onClick={() => navigate('decisions', { focus: i.id })}>
                  <span className="hql-meta">{a ? <Face agent={a} size={22} /> : null}<span>{a ? a.name.split(' ')[0] : 'Someone'} · {d.kind}</span><em>{ago(d.at)}</em></span>
                  <strong>{clip(d.title, 200)}</strong>
                </button>
                {a && i.kind !== 'order' ? <div className="hql-vp"><VoicePlayer id={i.id} text={d.title} slug={a.slug} name={a.name} variant="compact" /></div> : null}
                <div className="hql-stack-act">
                  <button type="button" className="hql-reply hql-focus" onClick={() => navigate('decisions', { focus: i.id })}>Open and answer</button>
                  <button type="button" className="hql-reply hql-focus" onClick={() => setStackAt((n) => Math.min(stack.length - 1, n + 1))} disabled={stackAt >= stack.length - 1}>Not now</button>
                </div>
                <p className="hql-stack-n">
                  <button type="button" className="hql-focus" aria-label="Previous decision" onClick={() => setStackAt((n) => Math.max(0, n - 1))} disabled={stackAt === 0}>◀</button>
                  {Math.min(stackAt, stack.length - 1) + 1} of {data.items.length}
                  <button type="button" className="hql-focus" aria-label="Next decision" onClick={() => setStackAt((n) => Math.min(stack.length - 1, n + 1))} disabled={stackAt >= stack.length - 1}>▶</button>
                  <span>Tab for next</span>
                </p>
              </div>
            );
          })()
        )}
        {data.items.length > 4 ? <button type="button" className="hql-more hql-focus" onClick={() => navigate('decisions')}>See all {data.items.length}</button> : null}
      </aside>

      <aside className="hql-gl hql-dock hql-right" data-fold={fold.right ? '1' : undefined} aria-label="Work">
        <h2><FoldBtn fold={fold} onToggle={toggleFold} k="right"><span>Work · orders</span><b>{openOrders.filter((o) => o.status === 'challenged').length ? `${openOrders.filter((o) => o.status === 'challenged').length} challenged` : `${openOrders.length} open`}</b></FoldBtn></h2>
        {openOrders.length === 0 ? <p className="hql-empty">No open orders.</p> : (
          <ul>
            {openOrders.map((o) => {
              const a = data.byId.get(o.agent_id);
              return (
                <li key={o.id}>
                  <button type="button" className="hql-focus hql-row" onClick={() => navigate('work', { sub: 'orders' })}>
                    {a ? <Face agent={a} size={22} /> : <span />}
                    <span>{clip(o.text, 60)}</span>
                    <em data-hot={o.status === 'challenged' || undefined}>{o.status === 'challenged' ? 'Challenged' : o.status === 'accepted' ? 'Accepted' : 'Given'}</em>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <button type="button" className="hql-more hql-focus" onClick={() => navigate('work', { sub: 'replay' })}>Replay the day</button>
      </aside>

      <aside className="hql-gl hql-dock hql-bottom" data-fold={fold.bottom ? '1' : undefined} aria-label="Meetings">
        <h2><FoldBtn fold={fold} onToggle={toggleFold} k="bottom"><span>Meetings</span><b>{live.length ? `${live.length} live` : 'none live'}</b></FoldBtn></h2>
        {(meetings.data ?? []).length === 0 ? <p className="hql-empty">No meetings yet.</p> : (
          <ul className="hql-meet">
            {(meetings.data ?? []).slice(0, 4).map((m) => (
              <li key={m.id}>
                <button type="button" className="hql-focus" onClick={() => navigate('meetings', { topic: m.topic })}>
                  <span className="hql-meta">{m.status !== 'closed' ? <i className="hql-live" aria-hidden /> : null}<span>{m.status === 'closed' ? 'Closed' : `Live · round ${m.round}`}</span><em>{ago(m.created_at)}</em></span>
                  <strong>{clip(m.topic, 60)}</strong>
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <div className="hql-gl hql-lights"><StatusLights onNavigate={navigate} variant="bar" /></div>

      {/* the sheet: any other screen, over a dimmed office */}
      {sheetOpen ? (
        <div className="hql-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) home(); }}>
          <section className="hql-sheet crew-hq hq-lb hq-root" data-view={view} aria-label={TITLE[view]}>
            <header className="hql-sheet-head">
              <h1>{TITLE[view]}</h1>
              {view === 'work' ? (
                <div role="tablist" aria-label="Work" className="hql-tabs">
                  {WORK_SUBS.map((s) => <button key={s} type="button" role="tab" aria-selected={workSub === s} onClick={() => navigate('work', { sub: s })} className="hql-focus">{WORK_LABEL[s]}</button>)}
                </div>
              ) : null}
              <button type="button" className="hql-close hql-focus" onClick={home} aria-label="Close and go back to the office">Close<kbd>Esc</kbd></button>
            </header>
            <div className="hql-sheet-body" id="hq-content" tabIndex={-1}>
              {view !== 'settings' ? <DaemonBanner className="mb-3" onOpen={() => navigate('settings')} /> : null}
              <LimitBanner slim={view === 'decisions'} className="mb-3" onOpen={() => navigate('agents', { sub: 'usage' })} />
              <div key={view + (sub ?? '')} className="hq-rise outline-none">{body}</div>
            </div>
          </section>
        </div>
      ) : null}

      <AgentDrawer agentId={agentId} data={data} onClose={closeAgent} initialTab={sp.get('atab') === 'messages' ? 'messages' : 'overview'} />
    </div>
  );
}
