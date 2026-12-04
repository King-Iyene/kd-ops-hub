import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const mutate = vi.fn();
vi.mock('../hooks', () => ({
  useSchedules: () => ({ isLoading: false, error: null, refetch: vi.fn(), data: [
    { jobname: 'crew_wake', schedule: '*/30 * * * *', active: true, last_run: '2026-12-03T10:00:00Z', last_status: 'succeeded', last_message: null, editable: true },
    { jobname: 'payroll-auto-draft', schedule: '0 6 * * *', active: true, last_run: null, last_status: null, last_message: null, editable: false },
  ] }),
  useSetSchedule: () => ({ mutate, isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { SchedulesView } from '../SchedulesView';

describe('SchedulesView', () => {
  it('lets the agents’ own jobs be edited or switched off, and leaves the others to code', () => {
    render(<SchedulesView />);
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    expect(screen.getByText('Changed in code only')).toBeTruthy();
    expect(screen.getByText('No run in 8 days')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Switch off' }));
    expect(mutate).toHaveBeenCalledWith({ jobname: 'crew_wake', active: false }, expect.anything());
  });
  it('asks before saving a changed time and sends the converted line', () => {
    render(<SchedulesView />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('How often'), { target: { value: 'minutes' } });
    fireEvent.change(screen.getByLabelText('Every how many minutes'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mutate).not.toHaveBeenCalledWith(expect.objectContaining({ schedule: '*/10 * * * *' }), expect.anything());
    fireEvent.click(screen.getByRole('button', { name: 'Yes, change it' }));
    expect(mutate).toHaveBeenCalledWith({ jobname: 'crew_wake', schedule: '*/10 * * * *' }, expect.anything());
  });
});
