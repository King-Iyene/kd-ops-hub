// WORK → Replay, as a Letterbox stage: one day of crew work played back over the agents' office, with a film-style caption for whoever is speaking,
// a subtitle line, and a control bar with a scrubber that has a tick for every chapter. Built from the records the database already keeps.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AvatarFace } from '@/features/office/AvatarFace';
import { probeArt } from '@/features/office/agentArt';
import { leaderEnd, placeCallouts } from '@/features/office/overlay/layout';
import { agentAvatar } from '@/features/office/world/agents';
import { WING_COLOR, type WingState } from '@/features/office/world/wingGlow';
import { useCrewChannel, useCrewMeetings, useCrewOrders, useCrewProposals } from '../useCrew';
import { useRunsOnDay } from './hooks';
import { useFlowWakes } from './queries';
import { buildReplay, chaptersOf, dayBounds, localDay, perEventMs, shiftDay, type ReplayEvent } from './replay';
import { Chip, EmptyState, LoadingRows } from './ui';
import type { HqData } from './useHq';

const KIND_WORD: Record<ReplayEvent['kind'], string> = { message: 'Message', wake: 'Woken', run: 'Run', proposal: 'Proposal', decision: 'Decision', order: 'Order', meeting: 'Meeting' };
const STATE_WORD: Record<WingState, string> = { idle: 'Standing by', working: 'Working', needs: 'Needs you', offline: 'Offline' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const SPEEDS = [1, 2, 4] as const;
const clock = (t: number, secs = false) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(secs ? { second: '2-digit' } : {}), hour12: false });
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const PLATE = '/crew/office-plate.jpg';   // optional: a picture of the office; without it the stage draws the agents' desks

const Icon = {
  prev: <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden><path d="M1 1v10M15 1L5 6l10 5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>,
  next: <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden><path d="M15 1v10M1 1l10 5-10 5z" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>,
  play: <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 1l10 6-10 6z" fill="currentColor" /></svg>,
  pause: <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d="M3 1h3v12H3zM8 1h3v12H8z" fill="currentColor" /></svg>,
};

export function ReplayView({ data }: { data: HqData }) {
  const today = localDay(Date.now());
  const [day, setDay] = useState(today);
  const [from, to] = dayBounds(day);
  const channel = useCrewChannel();
  const wakes = useFlowWakes(true);
  const runs = useRunsOnDay(from, to, true);
  const waiting = useCrewProposals('waiting');
  const carry = useCrewProposals('carry_out');
  const history = useCrewProposals('history');
  const orders = useCrewOrders();
  const meetings = useCrewMeetings(true);
  const loading = [channel, wakes, runs, waiting, carry, history, orders, meetings].some((q) => q.isLoading);

  const events = useMemo(() => buildReplay({
    day, messages: channel.data ?? [], wakes: wakes.data ?? [], runs: runs.data ?? [],
    proposals: [...(waiting.data ?? []), ...(carry.data ?? []), ...(history.data ?? [])], orders: orders.data ?? [], meetings: meetings.data ?? [],
    nameOf: (id) => (id ? data.byId.get(id)?.name.split(' ')[0] ?? 'Someone' : 'Someone'),
  }), [day, channel.data, wakes.data, runs.data, waiting.data, carry.data, history.data, orders.data, meetings.data, data.byId]);
  const chapters = useMemo(() => chaptersOf(events), [events]);

  const n = events.length;
  const per = perEventMs(n);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [subs, setSubs] = useState(true);
  // a new day, or new records for it: stop, and rest on the last event (the state the day ended in)
  useEffect(() => { setPlaying(false); setIdx(Math.max(0, n - 1)); }, [day, n]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setIdx((i) => i + 1), Math.max(60, per / speed));
    return () => window.clearInterval(t);
  }, [playing, per, speed]);
  useEffect(() => { if (playing && idx >= n - 1) setPlaying(false); }, [playing, idx, n]);
  const at = Math.min(idx, Math.max(0, n - 1));
  const cur = events[at];
  const chap = chapters.find((c) => at >= c.start && at <= c.end);

  const play = () => { if (at >= n - 1) setIdx(0); setPlaying(true); };
  const jump = (dir: -1 | 1) => {
    setPlaying(false);
    if (!chapters.length) return;
    const here = chap?.index ?? 0;
    if (dir > 0) setIdx(chapters[Math.min(chapters.length - 1, here + 1)].start);
    else setIdx(at > (chap?.start ?? 0) ? chap!.start : chapters[Math.max(0, here - 1)].start);
  };
  const nextDecision = () => { const k = events.findIndex((e, i) => i > at && (e.kind === 'proposal' || e.kind === 'decision')); if (k >= 0) { setPlaying(false); setIdx(k); } };

  const dayLabel = new Date(from).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <div className="rs">
      <div className="rs-days">
        <button type="button" className="rs-btn" onClick={() => setDay(shiftDay(day, -1))} aria-label="Previous day">{Icon.prev}</button>
        <p>{dayLabel}{day === today ? ' · today' : ''}</p>
        <button type="button" className="rs-btn" disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))} aria-label="Next day">{Icon.next}</button>
      </div>
      {loading ? <LoadingRows rows={3} label="Loading the day" /> : n === 0 ? (
        <EmptyState title="Nothing was recorded this day">Messages, wake-ups, runs, proposals, orders and meetings of the day show here. Older days may be partly missing: the screen only holds the most recent records.</EmptyState>
      ) : (
        <>
          <Stage data={data} events={events} at={at} cur={cur} chap={chap} chapterCount={chapters.length} subs={subs} dayLabel={dayLabel} />
          <div className="rs-ctrl" role="group" aria-label="Replay controls">
            <div className="rs-row">
              <button type="button" className="rs-btn" onClick={() => jump(-1)} aria-label="Previous chapter">{Icon.prev}</button>
              <button type="button" className="rs-btn rs-play" onClick={() => (playing ? setPlaying(false) : play())} aria-label={playing ? 'Pause' : 'Play the day'}>{playing ? Icon.pause : Icon.play}</button>
              <button type="button" className="rs-btn" onClick={() => jump(1)} aria-label="Next chapter">{Icon.next}</button>
              <span className="rs-tc">{clock(cur.at, true)} <em>/ {clock(events[n - 1].at, true)}</em></span>
              {chap ? <span className="rs-now"><b>{ROMAN[chap.index]}</b> {chap.title}<i>{chap.end - chap.start + 1} events</i></span> : null}
              <span className="rs-opts">
                <button type="button" className="rs-opt" aria-pressed={subs} onClick={() => setSubs(!subs)}>Subtitles</button>
                <button type="button" className="rs-opt" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed} times, press to change`}>Speed {speed}×</button>
                <button type="button" className="rs-opt" onClick={nextDecision}>Jump to decision</button>
              </span>
            </div>
            <Scrubber events={events} chapters={chapters} at={at} onSeek={(i) => { setPlaying(false); setIdx(i); }} />
          </div>
          <details className="rs-log">
            <summary>Transcript of the day <span>{n} things happened</span></summary>
            <ol aria-label="The day, in order">
              {events.slice(0, at + 1).map((e) => (
                <li key={e.id}><span className="hq-num">{clock(e.at)}</span><span className="rs-log-t">{e.text}</span><Chip tone={e.tone === 'neutral' ? 'neutral' : e.tone}>{KIND_WORD[e.kind]}</Chip></li>
              ))}
            </ol>
          </details>
        </>
      )}
    </div>
  );
}

/** Which of the four wing lights an agent shows at this moment of the replay. */
function stateAt(events: ReplayEvent[], at: number, agentId: string, offline: boolean): WingState {
  let last: ReplayEvent | undefined;
  for (let i = at; i >= 0 && i > at - 4; i--) if (events[i].agentId === agentId) { last = events[i]; break; }
  if (last) return last.kind === 'proposal' || (last.kind === 'order' && last.tone === 'warn') ? 'needs' : 'working';
  return offline ? 'offline' : 'idle';
}

function Stage({ data, events, at, cur, chap, chapterCount, subs, dayLabel }: { data: HqData; events: ReplayEvent[]; at: number; cur: ReplayEvent; chap?: { index: number; title: string }; chapterCount: number; subs: boolean; dayLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1200, h: 502 });
  const [plate, setPlate] = useState(false);
  const [ready, setReady] = useState(false);   // labels only glide once they have found their first places
  useEffect(() => {
    const el = box.current; if (!el) return;
    const read = () => setSize({ w: el.clientWidth || 1200, h: el.clientHeight || 502 });
    read();
    const raf = requestAnimationFrame(() => setReady(true));
    if (typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(raf);
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  useEffect(() => { let live = true; void probeArt(PLATE).then((ok) => { if (live) setPlate(ok); }); return () => { live = false; }; }, []);

  const agents = useMemo(() => [...data.agents].sort((a, b) => a.name.localeCompare(b.name)), [data.agents]);
  const portrait = size.h > size.w * 0.8;   // a phone: rows sit higher so the caption has the bottom
  const cols = Math.max(1, Math.ceil(agents.length / 2));
  const spot = (i: number) => {
    const row = i < cols ? 0 : 1; const c = row === 0 ? i : i - cols; const inRow = row === 0 ? Math.min(cols, agents.length) : agents.length - cols;
    const stagger = row === 1 ? 0.5 / Math.max(1, cols) * (cols - inRow) : 0;
    return { x: size.w * (0.1 + 0.8 * ((c + 0.5) / cols + stagger)), y: size.h * (portrait ? (row === 0 ? 0.28 : 0.5) : row === 0 ? 0.36 : 0.68) };
  };
  const rows = agents.map((a, i) => {
    const st = stateAt(events, at, a.id, a.status === 'offline');
    const latest = [...events.slice(0, at + 1)].reverse().find((e) => e.agentId === a.id);
    const word = st === 'offline' ? 'offline' : latest ? short(latest.text.replace(/^[^:]+:\s*/, ''), 30) : STATE_WORD[st].toLowerCase();
    const first = a.name.split(' ')[0];
    return { a, st, first, word, ...spot(i), w: Math.min(280, 28 + (first.length + word.length) * 7.4), h: 26 };
  });
  // the ones who need you, then the ones working, get the nearest spots
  const order = [...rows].sort((x, y) => (y.st === 'needs' ? 2 : y.st === 'working' ? 1 : 0) - (x.st === 'needs' ? 2 : x.st === 'working' ? 1 : 0));
  const placed = new Map(placeCallouts(order.map((r) => ({ id: r.a.id, x: r.x, y: r.y, w: r.w, h: r.h })), size, 30).map((p) => [p.id, p]));
  const wing: WingState = rows.some((r) => r.st === 'needs') ? 'needs' : rows.some((r) => r.st === 'working') ? 'working' : rows.every((r) => r.st === 'offline') ? 'offline' : 'idle';
  const who = cur.agentId ? data.byId.get(cur.agentId) : undefined;
  const whoState = who ? stateAt(events, at, who.id, who.status === 'offline') : 'idle';
  const body = cur.text.replace(/^[^:]+:\s*/, '');

  return (
    <div className="rs-stage" data-ready={ready || undefined} ref={box} role="img" aria-label={`The agents' office on ${dayLabel}. ${cur.text}`}>
      <div className="rs-pic" style={plate ? { backgroundImage: `url(${PLATE})` } : undefined} data-plate={plate || undefined} />
      {!plate ? <div className="rs-plan" aria-hidden>
        <b className="rs-wing" style={{ ['--c' as string]: WING_COLOR[wing] }} />
        {!portrait ? <s className="rs-table"><u /><u /><u /><u /></s> : null}
        <s className="rs-door" />
        {rows.map((r) => <i key={r.a.id} style={{ left: r.x - 40, top: r.y - 12 }}><u /></i>)}
      </div> : null}
      <div className="rs-grade" /><div className="rs-tint" />
      <div className="rs-glows" aria-hidden>
        {rows.map((r) => <i key={r.a.id} style={{ left: r.x - 56, top: r.y - 46, ['--c' as string]: WING_COLOR[r.st], opacity: r.st === 'offline' ? 0.4 : r.st === 'idle' ? 0.7 : 1 }} data-state={r.st} />)}
      </div>
      <div className="rs-vig" /><div className="rs-grain" />
      <svg className="rs-leads" width={size.w} height={size.h} aria-hidden>
        {rows.map((r) => { const p = placed.get(r.a.id)!; const e = leaderEnd(p); return <g key={r.a.id}><path d={`M${r.x} ${r.y} L${e.x} ${e.y}`} /><circle cx={r.x} cy={r.y} r="3.5" /></g>; })}
      </svg>
      {rows.map((r) => { const p = placed.get(r.a.id)!; return <div key={r.a.id} className="rs-call" data-state={r.st} style={{ left: p.x, top: p.y, ['--c' as string]: WING_COLOR[r.st] }}><span>{r.first.toUpperCase()}<small>{r.word}</small></span></div>; })}

      <div className="rs-hud"><p className="rs-rec"><i />Replay · {dayLabel}</p><p className="rs-hud2">Agents room · overhead · {clock(events[0].at)} to {clock(events[events.length - 1].at)}</p></div>
      {chap && chapterCount > 0 ? <div className="rs-chap"><b>Chapter {ROMAN[chap.index]}</b><span>{chap.title}</span></div> : null}
      {who ? (
        <div className="rs-lower" style={{ ['--c' as string]: WING_COLOR[whoState] }}>
          <AvatarFace avatar={agentAvatar(who)} size={66} name={who.name} square />
          <div><p className="rs-nm">{who.name.toUpperCase()}</p><p className="rs-rl">{who.title}</p><span className="rs-st">{STATE_WORD[whoState]}</span></div>
        </div>
      ) : null}
      {subs ? <p className="rs-sub" key={cur.id} aria-live="off">{body}<small>{who ? `${who.name} · ${who.department || who.title}` : KIND_WORD[cur.kind]} · {clock(cur.at)}</small></p> : null}
    </div>
  );
}

function Scrubber({ events, chapters, at, onSeek }: { events: ReplayEvent[]; chapters: { index: number; start: number; end: number; title: string }[]; at: number; onSeek: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const n = events.length;
  const t0 = events[0].at; const span = Math.max(1, events[n - 1].at - t0);
  const pos = (i: number) => (n === 1 ? 0 : (events[i].at - t0) / span);
  const seek = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    let best = 0; for (let i = 0; i < n; i++) if (Math.abs(pos(i) - f) < Math.abs(pos(best) - f)) best = i;
    onSeek(best);
  };
  const key = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowUp') onSeek(Math.min(n - 1, at + 1));
    else if (k === 'ArrowLeft' || k === 'ArrowDown') onSeek(Math.max(0, at - 1));
    else if (k === 'Home') onSeek(0); else if (k === 'End') onSeek(n - 1); else return;
    e.preventDefault();
  };
  return (
    <div className="rs-track" role="slider" tabIndex={0} aria-label="Position in the day" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={at} aria-valuetext={`${clock(events[at].at)}, event ${at + 1} of ${n}`}
      onKeyDown={key} onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); seek(e.clientX); }} onPointerMove={(e) => { if (e.buttons) seek(e.clientX); }}>
      <div className="rs-in" ref={ref}>
      <div className="rs-rail" /><div className="rs-played" style={{ width: `${pos(at) * 100}%` }} />
      {events.map((e, i) => <div key={e.id} className="rs-ev" style={{ left: `${pos(i) * 100}%` }} />)}
      {chapters.map((c) => (
        <div key={c.index}>
          <div className="rs-tick" data-on={c.index === chapters.find((x) => at >= x.start && at <= x.end)?.index || undefined} style={{ left: `${pos(c.start) * 100}%` }} />
          <div className="rs-lab" data-on={c.index === chapters.find((x) => at >= x.start && at <= x.end)?.index || undefined} data-end={pos(c.start) > 0.82 || undefined} style={{ left: `${pos(c.start) * 100}%` }}><em>{ROMAN[c.index]}</em>{c.title}</div>
        </div>
      ))}
      <div className="rs-head" style={{ left: `${pos(at) * 100}%` }} />
      </div>
    </div>
  );
}
