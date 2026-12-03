import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewAgent, CrewProposal } from '../../crewDb';

const NOW = Date.now();
const agent: CrewAgent = { id: 'a1', slug: 'cfo', name: 'Hale Stone', title: 'CFO', role: 'cfo', department: 'Executive', company: 'All', reports_to: null, status: 'idle', activity: '', last_seen_at: null, office_x: null, office_y: null, color: '#6366f1', active: true };
const proposal = (id: string, minutesAgo: number): CrewProposal => ({
  id, agent_id: 'a1', action: 'advice.finance', base_id: null, table_id: null, summary: `Summary ${id}`, rationale: 'Because.', evidence: {}, payload: {}, risk: 'medium', status: 'pending', requires_approver: 'owner', endorsements: [],
  decision_note: null, result: {}, error: null, remind_count: 0, created_at: new Date(NOW - minutesAgo * 60_000).toISOString(), decided_at: null, executed_at: null,
});
const state = vi.hoisted(() => ({ proposals: [] as unknown[] }));
vi.mock('../../useCrew', () => {
  const q = (data: unknown) => ({ data, isLoading: false, error: null });
  const noServerDismissals = { server: undefined, ready: false, save: vi.fn(), restore: vi.fn() };
  const mut = () => ({ mutate: vi.fn(), isPending: false });
  return { useServerDismissals: () => noServerDismissals, useCrewAgents: () => q([agent]), useCrewInbox: () => q([]), useCrewProposals: () => q(state.proposals), useCrewOrders: () => q([]), useDecideProposal: mut, useSay: mut, useMarkRead: mut, useResolveOrder: mut, useGiveOrder: mut };
});
vi.mock('../../components/PauseToggle', () => ({ usePausedAgents: () => ({ data: [] }), PauseToggle: () => null }));
vi.mock('../hooks', () => ({ useCrewAllAgents: () => ({ data: [agent] }), useWakeQueue: () => ({ data: undefined }) }));
vi.mock('@/features/office/AvatarFace', () => ({ AvatarFace: () => null }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('../../components/ApprovalsTab', () => ({ ApprovalsTab: () => null }));
vi.mock('../../components/MistakeFlagsPanel', () => ({ MistakeFlagsPanel: () => null }));

import { DecisionsView } from '../DecisionsView';

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => vi.useRealTimers());

describe('a decided card slides out', () => {
  it('shows the card that just left as an inert ghost for a moment, then removes it', () => {
    state.proposals = [proposal('one', 90), proposal('two', 30)];
    const { container, rerender } = render(<DecisionsView />);
    expect(container.querySelector('.hq-exit')).toBeNull();
    state.proposals = [proposal('two', 30)];   // 'one' was approved: it leaves the stack
    rerender(<DecisionsView />);
    const ghost = container.querySelector('.hq-exit');
    expect(ghost).toBeTruthy();
    expect(ghost?.getAttribute('aria-hidden')).toBe('true');
    expect(ghost?.textContent).toContain('Summary one');
    act(() => { vi.advanceTimersByTime(250); });
    expect(container.querySelector('.hq-exit')).toBeNull();
  });

  it('does not show a ghost when you only move to another card', () => {
    state.proposals = [proposal('one', 90), proposal('two', 30)];
    const { container } = render(<DecisionsView />);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true })); });
    expect(container.querySelector('.hq-exit')).toBeNull();
  });
});

describe('spacing comes from the shared tokens', () => {
  const dir = resolve(process.cwd(), 'src/features/crew/hq');
  const css = readFileSync(resolve(dir, 'hq.css'), 'utf8');

  it('defines the 4 px scale, the paddings and the radii', () => {
    for (const t of ['--hq-s1: 4px', '--hq-s2: 8px', '--hq-s4: 16px', '--hq-pad:', '--hq-pad-lg:', '--hq-radius:', '--hq-radius-sm:', '--hq-gap:']) expect(css).toContain(t);
    for (const c of ['.hq-pad ', '.hq-pad-sm ', '.hq-pad-lg ', '.hq-pad-xl ', '.hq-embed', '.hq-stack']) expect(css).toContain(c);
  });

  it('no hq card sets its own raw padding', () => {
    const offenders: string[] = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.tsx'))) {
      readFileSync(resolve(dir, f), 'utf8').split('\n').forEach((line, i) => { if (line.includes('<HqCard') && /[ "']p-[0-9]/.test(line)) offenders.push(`${f}:${i + 1}`); });
    }
    expect(offenders).toEqual([]);
  });

  it('the older Settings cards are wrapped in the shared rhythm rather than rewritten', () => {
    const src = readFileSync(resolve(dir, 'SettingsView.tsx'), 'utf8');
    expect((src.match(/hq-embed/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
