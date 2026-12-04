// Crew HQ's backdrop: a top-down drawing of a calm office that the glass panels sit on, so the screens feel like they float over a working floor.
// Little people walk the corridors, fetch coffee and sit at desks; the light follows the time of day. It is only a picture: it carries no data,
// takes no clicks, is hidden from screen readers and stands still when the visitor asks for reduced motion.
import { memo, useEffect, useState } from 'react';

type Tod = 'dawn' | 'day' | 'dusk' | 'night';
/** The part of the day the light should show. */
export function timeOfDay(h: number): Tod { return h >= 6 && h < 9 ? 'dawn' : h >= 9 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night'; }

/** Each walker: a shirt colour, how long one lap takes, where on the lap they start, and the loop they walk (ids below). */
const WALKERS: { c: string; hair: string; dur: number; start: number; path: string }[] = [
  { c: '#7d8fa6', hair: '#3b2416', dur: 46, start: 0, path: 'corridor' },
  { c: '#8a9a94', hair: '#161616', dur: 52, start: 0.5, path: 'corridor' },
  { c: '#a08a86', hair: '#5b3520', dur: 38, start: 0.2, path: 'kitchen' },
  { c: '#6f8aa8', hair: '#1f1f1f', dur: 44, start: 0.7, path: 'kitchen' },
  { c: '#8b88a6', hair: '#2a1a12', dur: 58, start: 0.1, path: 'meeting' },
  { c: '#9a9288', hair: '#101010', dur: 49, start: 0.6, path: 'meeting' },
  { c: '#6d909a', hair: '#4a2c1a', dur: 41, start: 0.35, path: 'lounge' },
  { c: '#a39b86', hair: '#111111', dur: 63, start: 0.85, path: 'lounge' },
];
/** Loops: closed, so nobody ever jumps back to the start. They run along corridors and through the doorways. */
const LOOPS: Record<string, string> = {
  corridor: 'M120 470 L1480 470 Q1520 470 1520 510 L1520 560 Q1520 600 1480 600 L120 600 Q80 600 80 560 L80 510 Q80 470 120 470 Z',
  kitchen: 'M700 600 L700 700 Q700 760 760 760 L1000 760 Q1060 760 1060 700 L1060 600 Q1060 560 1020 560 L740 560 Q700 560 700 600 Z',
  meeting: 'M1060 300 L1060 470 Q1060 500 1090 500 L1330 500 Q1360 500 1360 470 L1360 300 Q1360 270 1330 270 L1090 270 Q1060 270 1060 300 Z',
  lounge: 'M130 640 L130 780 Q130 820 170 820 L560 820 Q600 820 600 780 L600 640 Q600 610 570 610 L160 610 Q130 610 130 640 Z',
};

const DESKS: { x: number; y: number }[] = [];
for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) DESKS.push({ x: 90 + c * 235, y: 70 + r * 170 });
const SEATED = [{ i: 0, c: '#6f8aa8' }, { i: 2, c: '#7d8fa6' }, { i: 3, c: '#8b88a6' }, { i: 5, c: '#8a9a94' }, { i: 6, c: '#a08a86' }];

function Plant({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} className="sc-plant">
      <circle r="24" className="sc-pot" />
      {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="0" cy="-13" rx="7" ry="15" transform={`rotate(${a})`} className="sc-leaf" />)}
      <circle r="6" className="sc-leaf2" />
    </g>
  );
}

function Person({ c, hair }: { c: string; hair: string }) {
  return (
    <g transform="scale(1.55)">
      <ellipse cx="1" cy="3" rx="13" ry="9" className="sc-shadow" />
      <ellipse rx="12" ry="8.5" fill={c} />
      <circle cx="2" r="6.4" fill="#e8b890" />
      <path d="M-4 -1 A6.6 6.6 0 0 1 8 -2 Q4 -5 -4 -1 Z" fill={hair} />
    </g>
  );
}

function SceneBase({ animate }: { animate: boolean }) {
  return (
    <svg className="hq-scene-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden focusable="false">
      <defs>
        <pattern id="sc-planks" width="160" height="26" patternUnits="userSpaceOnUse"><rect width="160" height="26" className="sc-floor" /><path d="M0 25.5H160M80 0V26" className="sc-plank-line" /></pattern>
        <linearGradient id="sc-shaft" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <radialGradient id="sc-lamp"><stop offset="0" stopColor="#f3ead9" stopOpacity="0.8" /><stop offset="1" stopColor="#f3ead9" stopOpacity="0" /></radialGradient>
        {Object.entries(LOOPS).map(([k, d]) => <path key={k} id={`loop-${k}`} d={d} />)}
      </defs>
      <rect width="1600" height="900" fill="url(#sc-planks)" />

      {/* rooms */}
      <rect x="20" y="20" width="1560" height="860" rx="26" className="sc-wall-outer" />
      <rect x="1050" y="40" width="500" height="280" rx="18" className="sc-glass-room" />
      <rect x="1190" y="120" width="260" height="96" rx="42" className="sc-table" />
      {[0, 1, 2, 3, 4].map((i) => <g key={i}><circle cx={1215 + i * 52} cy="102" r="13" className="sc-chair" /><circle cx={1215 + i * 52} cy="234" r="13" className="sc-chair" /></g>)}
      <rect x="40" y="610" width="540" height="240" rx="28" className="sc-rug" />
      <rect x="70" y="650" width="190" height="60" rx="22" className="sc-sofa" /><rect x="70" y="750" width="190" height="60" rx="22" className="sc-sofa" /><rect x="320" y="676" width="130" height="90" rx="18" className="sc-coffee-table" />
      <rect x="720" y="640" width="320" height="52" rx="14" className="sc-counter" />{[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={760 + i * 48} cy="716" r="12" className="sc-chair" />)}
      <rect x="1180" y="640" width="360" height="190" rx="22" className="sc-rug2" /><rect x="1230" y="690" width="200" height="60" rx="16" className="sc-counter" />

      {/* desks */}
      {DESKS.map((d, i) => (
        <g key={i} transform={`translate(${d.x} ${d.y})`}>
          <circle cx="60" cy="86" r="16" className="sc-chair" />
          <rect width="120" height="56" rx="10" className="sc-desk" />
          <rect x="38" y="10" width="44" height="26" rx="4" className="sc-screen" style={animate ? { animationDelay: `${(i * 1.7) % 6}s` } : undefined} />
          <circle cx="104" cy="14" r="6" className="sc-mug" />
        </g>
      ))}
      {SEATED.map((p) => <g key={p.i} transform={`translate(${DESKS[p.i].x + 60} ${DESKS[p.i].y + 80}) rotate(-90)`}><Person c={p.c} hair="#2a1a12" /></g>)}

      <Plant x="60" y="440" /><Plant x="1530" y="440" s={1.2} /><Plant x="640" y="450" s={0.9} /><Plant x="1010" y="860" s={0.9} /><Plant x="620" y="850" s={0.8} /><Plant x="1560" y="60" s={0.8} />

      {/* light: window shafts along the top, warm lamps over the desks */}
      <g className="sc-shafts">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${150 + i * 260} 20 L${230 + i * 260} 20 L${400 + i * 260} 420 L${270 + i * 260} 420 Z`} fill="url(#sc-shaft)" />)}</g>
      <g className="sc-lamps">{DESKS.map((d, i) => <circle key={i} cx={d.x + 60} cy={d.y + 30} r="78" fill="url(#sc-lamp)" />)}</g>

      {/* people */}
      {WALKERS.map((w, i) => (
        <g key={i}>
          {animate ? (
            <g><Person c={w.c} hair={w.hair} />
              <animateMotion dur={`${w.dur}s`} repeatCount="indefinite" rotate="auto" begin={`-${(w.start * w.dur).toFixed(1)}s`}><mpath href={`#loop-${w.path}`} /></animateMotion>
            </g>
          ) : (
            <g transform={`translate(${[300, 900, 760, 1000, 1120, 1300, 200, 480][i]} ${[470, 600, 700, 560, 300, 470, 700, 810][i]})`}><Person c={w.c} hair={w.hair} /></g>
          )}
        </g>
      ))}
    </svg>
  );
}
const Scene = memo(SceneBase);

/** The picture, pinned behind the page. `peek` lowers the veil so the office shows as it is. */
export function HqBackdrop() {
  const [tod, setTod] = useState<Tod>(() => timeOfDay(new Date().getHours()));
  const [still, setStill] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const t = window.setInterval(() => setTod(timeOfDay(new Date().getHours())), 10 * 60_000);
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const onMq = () => setStill(!!mq?.matches);
    mq?.addEventListener?.('change', onMq);
    return () => { window.clearInterval(t); mq?.removeEventListener?.('change', onMq); };
  }, []);
  return (
    <div className="hq-scene" data-tod={tod} aria-hidden data-testid="hq-backdrop">
      <Scene animate={!still} />
      <div className="hq-scene-tint" />
      <div className="hq-scene-veil" />
    </div>
  );
}
