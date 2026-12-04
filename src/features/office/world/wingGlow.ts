// The agents' office shows one state for everybody in the office, since only the owner sees the agents themselves. One palette is used by the rings of the office, its rooms
// and the labels, so what you see from outside is the same light you find inside. The light itself is drawn in wingFx.ts and it moves.
export type WingState = 'offline' | 'idle' | 'working' | 'needs';
/** The colour of each state, exactly: green when they stand by, violet while they work, orange when something waits for you, grey when they are away. The roof, every room and the labels use these same values. */
export const WING_COLOR: Record<WingState, string> = { idle: '#3dffa6', working: '#b48cff', needs: '#ffb340', offline: '#b4bcc6' };
export const WING_LABEL: Record<WingState, string> = { idle: 'Agents: standing by', working: 'Agents: working', needs: 'Agents: waiting for you', offline: 'Agents: offline' };
export const asWingState = (v: unknown): WingState | null => (v === 'offline' || v === 'idle' || v === 'working' || v === 'needs' ? v : null);

/** The state of one agent, for their pod and their callout: away, needs you (they asked, or wait for your approval), working (also thinking or in a meeting), else standing by. */
export function agentWingState(a: { status: string }, intent?: { wantsOwner?: boolean }): WingState {
  if (a.status === 'offline') return 'offline';
  if (intent?.wantsOwner || a.status === 'waiting_approval') return 'needs';
  if (a.status === 'working' || a.status === 'thinking' || a.status === 'meeting') return 'working';
  return 'idle';
}
