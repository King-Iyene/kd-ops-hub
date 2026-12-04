// The Overlay: a small glass callout for each agent (name, what they are doing or asking, the colour of their state) joined to their desk by a thin leader line,
// laid over the office. It only exists while it is switched on, and then it moves labels with the DOM, never React state, so the canvas is not slowed.
import { useEffect, useMemo, useRef } from 'react';
import type { AgentInfo } from '../world/agents';
import type { AgentIntent } from '../world/intents';
import { WING_COLOR, type WingState } from '../world/wingGlow';
import { leaderEnd, placeCallouts, type Memory } from './layout';
import './overlay.css';

export interface Spot { id: string; x: number; y: number }

const STATE_WORD: Record<WingState, string> = { idle: 'standing by', working: 'working', needs: 'needs you', offline: 'offline' };
const short = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/** The state colour of an agent, the same four lights as the wing glow: green idle, violet working, orange needs you, grey offline. */
export function agentState(a: Pick<AgentInfo, 'status'>, intent?: Pick<AgentIntent, 'wantsOwner'>): WingState {
  if (a.status === 'offline') return 'offline';
  if (intent?.wantsOwner || a.status === 'waiting_approval') return 'needs';
  if (a.status === 'working' || a.status === 'thinking' || a.status === 'meeting') return 'working';
  return 'idle';
}
export function calloutText(a: Pick<AgentInfo, 'status' | 'activity'>, state: WingState, intent?: Pick<AgentIntent, 'title'>): string {
  if (state === 'needs' && intent?.title) return short(intent.title, 40);
  const act = (a.activity ?? '').replace(/\s+/g, ' ').trim();
  return act && state !== 'offline' ? short(act, 40) : STATE_WORD[state];
}

/** `hq`: the Crew HQ version (concept 40): a bigger card with the role and the state word, a ring on the desk, a leader in the state colour, and a press opens the agent. */
export function AgentOverlay({ agents, intents, spotsRef, hq = false, onPick }: { agents: AgentInfo[]; intents?: Record<string, AgentIntent>; spotsRef: React.MutableRefObject<Spot[]>; hq?: boolean; onPick?: (id: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => agents.map((a) => {
    const intent = intents?.[a.id];
    const state = agentState(a, intent);
    return { id: a.id, first: a.name.split(' ')[0], name: a.name, role: a.title, state, text: calloutText(a, state, intent) };
  }), [agents, intents]);
  const labels = useRef(new Map<string, HTMLDivElement>());
  const lines = useRef(new Map<string, SVGGElement>());

  useEffect(() => {
    const memory: Memory = new Map();
    const sizes = new Map<string, { w: number; h: number }>();
    let raf = 0;
    const order = (id: string) => { const r = rows.find((x) => x.id === id); return r?.state === 'needs' ? 0 : r?.state === 'working' ? 1 : 2; };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const el = host.current; if (!el) return;
      const frame = { w: el.clientWidth, h: el.clientHeight };
      const visible = spotsRef.current.filter((s) => s.x > -20 && s.y > -20 && s.x < frame.w + 20 && s.y < frame.h + 20).sort((a, b) => order(a.id) - order(b.id));
      const anchors = visible.flatMap((s) => {
        const label = labels.current.get(s.id); if (!label) return [];
        let size = sizes.get(s.id);
        if (!size || size.w === 0) { size = { w: label.offsetWidth, h: label.offsetHeight }; sizes.set(s.id, size); }
        return [{ id: s.id, x: s.x, y: s.y, w: size.w, h: size.h }];
      });
      const placed = new Map(placeCallouts(anchors, frame, hq ? 44 : 30, memory).map((p) => [p.id, p]));
      for (const [id, label] of labels.current) {
        const p = placed.get(id); const g = lines.current.get(id);
        if (!p) { label.style.visibility = 'hidden'; if (g) g.style.visibility = 'hidden'; continue; }
        label.style.visibility = 'visible';
        label.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
        if (g) {
          const e = leaderEnd(p);
          g.style.visibility = 'visible';
          (g.firstChild as SVGPathElement).setAttribute('d', `M${p.ax.toFixed(1)} ${p.ay.toFixed(1)}L${e.x.toFixed(1)} ${e.y.toFixed(1)}`);
          for (const c of Array.from(g.querySelectorAll('circle'))) { c.setAttribute('cx', p.ax.toFixed(1)); c.setAttribute('cy', p.ay.toFixed(1)); }
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [rows, spotsRef, hq]);
  return (
    <div ref={host} className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden={hq ? undefined : true}>
      <svg className="absolute inset-0 h-full w-full">
        {rows.map((r) => (
          <g key={r.id} ref={(n) => { if (n) lines.current.set(r.id, n); else lines.current.delete(r.id); }} style={{ visibility: 'hidden' }}>
            <path stroke={hq ? WING_COLOR[r.state] : 'rgba(215,217,219,.8)'} strokeWidth={hq ? 1.5 : 1} fill="none" />
            {hq ? <circle r="17" fill="none" stroke={WING_COLOR[r.state]} strokeWidth="1.2" strokeDasharray="3 5" /> : null}
            <circle r={hq ? 3.2 : 3.5} fill={hq ? WING_COLOR[r.state] : 'rgba(5,5,5,.35)'} stroke={hq ? 'none' : '#fff'} strokeWidth="1" />
          </g>
        ))}
      </svg>
      {rows.map((r) => (
        hq ? (
          <button key={r.id} type="button" ref={(n) => { if (n) labels.current.set(r.id, n as unknown as HTMLDivElement); else labels.current.delete(r.id); }} onClick={() => onPick?.(r.id)} aria-label={`${r.name}, ${STATE_WORD[r.state]}. Open profile`} className="ao-call ao-hq" data-state={r.state} style={{ ['--c' as string]: WING_COLOR[r.state], visibility: 'hidden' }}>
            <span><b>{r.name}</b><em>{r.role}</em><p>{r.text}</p><u><i aria-hidden />{STATE_WORD[r.state]}</u></span>
          </button>
        ) : (
        <div key={r.id} ref={(n) => { if (n) labels.current.set(r.id, n); else labels.current.delete(r.id); }} className="ao-call" data-state={r.state} style={{ ['--c' as string]: WING_COLOR[r.state], visibility: 'hidden' }}>
          <span>{r.first.toUpperCase()}<small>{r.text}</small></span>
        </div>
        )
      ))}
    </div>
  );
}
