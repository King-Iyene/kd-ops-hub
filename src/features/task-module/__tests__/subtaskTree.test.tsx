import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const kids: Record<string, { id: string; title: string; status: string; list_id: string; parent_id: string; assignee_id: null; due_date: null }[]> = {
  top: [{ id: 'a', title: 'Subtask A', status: 'to_do', list_id: 'l', parent_id: 'top', assignee_id: null, due_date: null }],
  a: [{ id: 'b', title: 'Sub-subtask B', status: 'done', list_id: 'l', parent_id: 'a', assignee_id: null, due_date: null }],
  b: [{ id: 'c', title: 'Level four C', status: 'to_do', list_id: 'l', parent_id: 'b', assignee_id: null, due_date: null }],
  c: [],
};

vi.mock('@/queries/useTaskModule', async () => {
  const actual = await vi.importActual<typeof import('@/queries/useTaskModule')>('@/queries/useTaskModule');
  return {
    ...actual,
    useSubtasks: (id: string | null) => ({ data: kids[id ?? ''] ?? [] }),
    useCreateTask: () => ({ mutate: vi.fn(), isPending: false }),
    useUpdateTask: () => ({ mutate: vi.fn(), isPending: false }),
  };
});
vi.mock('@/store/authStore', () => ({ useAuthStore: () => ({ profile: { id: 'u1', role: 'admin' } }) }));
vi.mock('../useOpenTask', () => ({ useOpenTask: () => ({ open: vi.fn(), close: vi.fn(), openTaskId: null }) }));

import { SubtasksSection } from '../TaskSections';

const top = { id: 'top', list_id: 'l', title: 'Top', status: 'to_do', parent_id: null } as never;

describe('subtasks can have subtasks', () => {
  it('shows the whole tree under a task: subtask, sub-subtask and below', () => {
    render(<SubtasksSection task={top} people={[]} levelsLeft={4} />);
    expect(screen.getByText('Subtask A')).toBeTruthy();
    expect(screen.getByText('Sub-subtask B')).toBeTruthy();
    expect(screen.getByText('Level four C')).toBeTruthy();
  });
  it('offers a way to add a subtask under a subtask while levels are left', () => {
    render(<SubtasksSection task={top} people={[]} levelsLeft={4} />);
    expect(screen.getByRole('button', { name: 'Add a subtask under Subtask A' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add a subtask under Sub-subtask B' })).toBeTruthy();
  });
  it('stops offering it at the deepest level (5 levels in all): the fifth level cannot have children', () => {
    render(<SubtasksSection task={top} people={[]} levelsLeft={3} />);   // a task already one level down: C sits on the last level
    expect(screen.getByRole('button', { name: 'Add a subtask under Sub-subtask B' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a subtask under Level four C' })).toBeNull();
  });
  it('a sub-subtask opened on its own with one level left cannot be nested further', () => {
    render(<SubtasksSection task={top} people={[]} levelsLeft={1} />);
    const row = screen.getByText('Subtask A').closest('div')!;
    expect(within(row.parentElement!).queryByRole('button', { name: /Add a subtask under/ })).toBeNull();
  });
});
