// The agents' office shows one state for everybody in the office, since only the owner sees the agents themselves. One palette is used by the roof, the rooms
// and the labels, so what you see from outside is the same light you find inside. The light itself is drawn in wingFx.ts and it moves.
export type WingState = 'offline' | 'idle' | 'working' | 'needs';
/** The colour of each state, exactly: green when they stand by, violet while they work, orange when something waits for you, grey when they are away. The roof, every room and the labels use these same values. */
export const WING_COLOR: Record<WingState, string> = { idle: '#3f9a6e', working: '#7c5ce0', needs: '#f08a36', offline: '#7a828c' };
/** A lighter shade of the SAME colour, for the light that moves over it (the colour itself never changes hue). */
export const WING_ACCENT: Record<WingState, string> = { idle: '#8ff0c0', working: '#c0a8ff', needs: '#ffc98a', offline: '#9aa3ad' };
export const WING_LABEL: Record<WingState, string> = { idle: 'Agents: standing by', working: 'Agents: working', needs: 'Agents: waiting for you', offline: 'Agents: offline' };
export const asWingState = (v: unknown): WingState | null => (v === 'offline' || v === 'idle' || v === 'working' || v === 'needs' ? v : null);

/** The colour the roof of the agents' office takes (null: left as plain roof). */
export const ROOF_TINT: Record<WingState, string | null> = { offline: null, idle: WING_COLOR.idle, working: WING_COLOR.working, needs: WING_COLOR.needs };
export const ROOF_PULSE: Record<WingState, number> = { offline: 0, idle: 0.15, working: 0.8, needs: 1 };
