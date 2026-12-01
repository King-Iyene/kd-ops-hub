// The glow over the agents' wing (their open floor and their boardroom): the one thing everybody in the office sees about the agents, since only the owner sees the agents themselves.
export type WingState = 'offline' | 'idle' | 'working' | 'needs';
export const WING_COLOR: Record<WingState, string> = { idle: '#22c55e', working: '#3b82f6', needs: '#f59e0b', offline: '#9ca3af' };
export const asWingState = (v: unknown): WingState | null => (v === 'offline' || v === 'idle' || v === 'working' || v === 'needs' ? v : null);
