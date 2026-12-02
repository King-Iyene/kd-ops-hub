// The agents' wing (their open floor, their boardroom and their lounge) shows one state for everybody in the office, since only the owner sees the agents themselves.
// Drawn flat: a faint tint, a solid edge and a small label. No glow.
export type WingState = 'offline' | 'idle' | 'working' | 'needs';
export const WING_COLOR: Record<WingState, string> = { idle: '#3fb27f', working: '#4c9aff', needs: '#e0a526', offline: '#7a828c' };
export const WING_LABEL: Record<WingState, string> = { idle: 'Agents: standing by', working: 'Agents: working', needs: 'Agents: waiting for you', offline: 'Agents: offline' };
export const asWingState = (v: unknown): WingState | null => (v === 'offline' || v === 'idle' || v === 'working' || v === 'needs' ? v : null);

/** The colour the roof of the agents' office takes: grey when they are away, green when they stand by, violet while they work, orange when something waits for you. */
export const ROOF_TINT: Record<WingState, string | null> = { offline: null, idle: '#3f9a6e', working: '#7c5ce0', needs: '#f08a36' };
export const ROOF_PULSE: Record<WingState, number> = { offline: 0, idle: 0.15, working: 0.8, needs: 1 };
