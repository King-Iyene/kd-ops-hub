// "The floor": where everyone is right now, drawn as rooms instead of a list. Working agents sit at their desks, meetings in the meeting room,
// anyone waiting on you stands at your door, the rest rest in the lounge. It reads straight off each agent's live status, so it is never a guess.
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { CrewAgent } from '../crewDb';
import { usePausedIds } from './pause';
import { Face } from './ui';

export type Room = 'desks' | 'meeting' | 'door' | 'corridor' | 'lounge' | 'away';
export const ROOMS: { id: Room; title: string; empty: string }[] = [
  { id: 'desks', title: 'At their desks', empty: 'No one is busy' },
  { id: 'door', title: 'At your door', empty: 'No one is waiting' },
  { id: 'meeting', title: 'Meeting room', empty: 'Empty' },
  { id: 'lounge', title: 'Lounge', empty: 'No one is free' },
];

/** Which room an agent is in, from their status. Paused or offline agents are away; walking ones are on their way (shown in the corridor). */
export function roomOf(a: Pick<CrewAgent, 'status'>, paused = false): Room {
  if (paused) return 'away';
  switch (a.status) {
    case 'working': case 'thinking': return 'desks';
    case 'waiting_approval': return 'door';
    case 'meeting': return 'meeting';
    case 'walking': return 'corridor';
    case 'offline': return 'away';
    default: return 'lounge';
  }
}

/** Sorts agents into their rooms (a pure function so it can be tested). */
export function placeAgents<T extends Pick<CrewAgent, 'id' | 'status'>>(agents: T[], paused: ReadonlySet<string>): Record<Room, T[]> {
  const out: Record<Room, T[]> = { desks: [], meeting: [], door: [], corridor: [], lounge: [], away: [] };
  for (const a of agents) out[roomOf(a, paused.has(a.id))].push(a);
  return out;
}

function RoomArt({ id }: { id: Room }): ReactNode {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <svg viewBox="0 0 64 40" className="hq-room-art" aria-hidden focusable="false" {...common}>
      {id === 'desks' ? <><rect x="6" y="14" width="22" height="10" rx="3" /><rect x="36" y="14" width="22" height="10" rx="3" /><rect x="12" y="8" width="10" height="6" rx="1.5" /><rect x="42" y="8" width="10" height="6" rx="1.5" /></> : null}
      {id === 'door' ? <><path d="M20 36V9a3 3 0 0 1 3-3h18a3 3 0 0 1 3 3v27M14 36h36" /><circle cx="38" cy="22" r="1.6" /></> : null}
      {id === 'meeting' ? <><ellipse cx="32" cy="20" rx="16" ry="8" /><circle cx="14" cy="20" r="3" /><circle cx="50" cy="20" r="3" /><circle cx="32" cy="6" r="3" /><circle cx="32" cy="34" r="3" /></> : null}
      {id === 'lounge' ? <><path d="M10 26v-6a5 5 0 0 1 5-5h34a5 5 0 0 1 5 5v6M8 26h48v6H8zM14 32v4M50 32v4" /></> : null}
    </svg>
  );
}

function RoomTile({ id, title, empty, agents, paused, onOpen }: { id: Room; title: string; empty: string; agents: CrewAgent[]; paused: ReadonlySet<string>; onOpen: (a: CrewAgent) => void }) {
  return (
    <section className="hq-room" data-room={id} aria-label={`${title}: ${agents.length}`}>
      <RoomArt id={id} />
      <header className="relative flex items-baseline justify-between gap-2">
        <h3 className="hq-room-title">{title}</h3>
        <span className="hq-num hq-room-count">{agents.length}</span>
      </header>
      <div className="relative mt-2 flex min-h-[2.75rem] flex-wrap content-start gap-1.5">
        {agents.length === 0 ? <span className="self-center text-xs text-muted-foreground">{empty}</span> : agents.map((a) => (
          <button key={a.id} type="button" onClick={() => onOpen(a)} className="hq-focus hq-room-face rounded-full" title={`${a.name}${a.activity ? `: ${a.activity}` : ''}`} aria-label={`${a.name}, ${a.status === 'waiting_approval' ? 'waiting for you' : a.status}. Open profile`}>
            <Face agent={a} size={34} paused={paused.has(a.id)} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function FloorMap({ agents, onOpen, className }: { agents: CrewAgent[]; onOpen: (a: CrewAgent) => void; className?: string }) {
  const paused = usePausedIds();
  const placed = placeAgents(agents, paused);
  const away = [...placed.away, ...placed.corridor];
  return (
    <section className={cn('hq-card hq-floor hq-pad-lg', className)} aria-label="The floor, who is where">
      <div className="mb-3 flex items-end justify-between gap-2">
        <div><p className="hq-eyebrow">The floor</p><p className="mt-0.5 text-sm text-muted-foreground">Who is where, right now</p></div>
        {away.length ? <span className="hq-meta">{away.length} away</span> : null}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {ROOMS.map((r) => <RoomTile key={r.id} {...r} agents={placed[r.id]} paused={paused} onOpen={onOpen} />)}
      </div>
    </section>
  );
}
