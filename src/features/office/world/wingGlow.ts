// The agents' office shows one state for everybody in the office, since only the owner sees the agents themselves. One palette is used by the rings of the office, its rooms
// and the labels, so what you see from outside is the same light you find inside. The light itself is drawn in wingFx.ts and it moves.
export type WingState = 'offline' | 'idle' | 'working' | 'needs';
/** The colour of each state, exactly: green when they stand by, violet while they work, orange when something waits for you, grey when they are away. The roof, every room and the labels use these same values. */
export const WING_COLOR: Record<WingState, string> = { idle: '#2ff29a', working: '#a07bff', needs: '#ffa032', offline: '#9aa3ad' };
export const WING_LABEL: Record<WingState, string> = { idle: 'Agents: standing by', working: 'Agents: working', needs: 'Agents: waiting for you', offline: 'Agents: offline' };
export const asWingState = (v: unknown): WingState | null => (v === 'offline' || v === 'idle' || v === 'working' || v === 'needs' ? v : null);
