// Crew HQ's own little pictures for the seven sections, drawn for it (a soft filled shape under a clean line), instead of the stock icon set every dashboard uses.
import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({ width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, focusable: false, ...p });
const soft = { fill: 'currentColor', fillOpacity: 0.16, stroke: 'none' } as const;

/** Today: a sun coming up over a horizon. */
export const GlyphToday = (p: P) => <svg {...base(p)}><path d="M5 17a7 7 0 0 1 14 0Z" {...soft} /><path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 5v2M5.6 8.6l1.4 1.4M18.4 8.6 17 10M3.5 12.5H5M19 12.5h1.5" /><path d="M8 20.5h8" /></svg>;
/** Decisions: a path that splits in two, one end with a tick. */
export const GlyphDecisions = (p: P) => <svg {...base(p)}><circle cx="6" cy="6" r="2.6" {...soft} /><path d="M6 8.6v3.2c0 2 1.6 3.2 3.4 3.2H15M6 8.6V6" /><circle cx="6" cy="6" r="2.6" /><path d="M15 15l2.2 2.2L21 12.8" /><path d="M6 11.8c0 3.3 2.6 5.8 6 5.8" opacity=".0" /></svg>;
/** Work: three cards fanned like a board. */
export const GlyphWork = (p: P) => <svg {...base(p)}><rect x="3.5" y="5" width="5.2" height="13" rx="1.8" {...soft} /><rect x="9.4" y="5" width="5.2" height="9" rx="1.8" {...soft} /><rect x="15.3" y="5" width="5.2" height="11" rx="1.8" {...soft} /><rect x="3.5" y="5" width="5.2" height="13" rx="1.8" /><rect x="9.4" y="5" width="5.2" height="9" rx="1.8" /><rect x="15.3" y="5" width="5.2" height="11" rx="1.8" /></svg>;
/** Agents: two people, one a little behind the other. */
export const GlyphAgents = (p: P) => <svg {...base(p)}><circle cx="9" cy="8.5" r="3.4" {...soft} /><path d="M2.8 19c.4-3.4 2.9-5.4 6.2-5.4s5.8 2 6.2 5.4Z" {...soft} /><circle cx="9" cy="8.5" r="3.4" /><path d="M2.8 19c.4-3.4 2.9-5.4 6.2-5.4s5.8 2 6.2 5.4" /><path d="M15.6 5.4a3.2 3.2 0 0 1 0 6M18 14c1.7.7 2.9 2.3 3.2 5" /></svg>;
/** Meetings: a round table with seats. */
export const GlyphMeetings = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="4.6" {...soft} /><circle cx="12" cy="12" r="4.6" /><circle cx="12" cy="3.8" r="1.5" /><circle cx="12" cy="20.2" r="1.5" /><circle cx="3.8" cy="12" r="1.5" /><circle cx="20.2" cy="12" r="1.5" /></svg>;
/** Memory: a bookmark with a leaf growing out of it. */
export const GlyphMemory = (p: P) => <svg {...base(p)}><path d="M6.5 3.5h11v17L12 16.6l-5.5 3.9Z" {...soft} /><path d="M6.5 3.5h11v17L12 16.6l-5.5 3.9Z" /><path d="M12 13.2V8.4M12 10.6c0-1.8 1.2-2.8 3-2.8 0 1.8-1.2 2.8-3 2.8ZM12 11.8c0-1.4-1-2.2-2.6-2.2 0 1.4 1 2.2 2.6 2.2Z" /></svg>;
/** Settings: two sliders. */
export const GlyphSettings = (p: P) => <svg {...base(p)}><path d="M4 8h16M4 16h16" /><circle cx="9" cy="8" r="2.6" {...soft} /><circle cx="15.5" cy="16" r="2.6" {...soft} /><circle cx="9" cy="8" r="2.6" /><circle cx="15.5" cy="16" r="2.6" /></svg>;
/** The eye for "peek at the office". */
export const GlyphPeek = (p: P) => <svg {...base(p)}><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" {...soft} /><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></svg>;
/** The mark: a small window onto a floor, with a person in it. */
export const GlyphMark = (p: P) => <svg {...base({ strokeWidth: 1.7, ...p })}><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" {...soft} /><rect x="3.5" y="3.5" width="17" height="17" rx="5.5" /><circle cx="12" cy="10.2" r="2.2" /><path d="M7.6 17c.5-2.1 2.1-3.3 4.4-3.3s3.9 1.2 4.4 3.3" /></svg>;
