import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RoomNameDialog } from '../RoomNameDialog';
import { defaultAvatar } from '../world/render';

const people = [
  { id: 'u1', name: 'Bright Temple', avatar: defaultAvatar('u1') },
  { id: 'u2', name: 'David Temple', avatar: defaultAvatar('u2') },
] as never[];
const zone = { id: 'office-3', name: 'Office 3', kind: 'office' };

describe('assigning a private office', () => {
  it('keeps the person you picked while the page behind keeps re-rendering', () => {
    const onSave = vi.fn();
    const ui = (current: object) => <RoomNameDialog zone={zone} directory={people} current={current as never} onClose={() => undefined} onSave={onSave} />;
    const { rerender } = render(ui({}));
    fireEvent.click(screen.getByText('David Temple'));
    expect(screen.getByText(/You picked David Temple/)).toBeTruthy();
    // the page re-renders with a brand-new (but equal) object, as it does many times a second
    for (let i = 0; i < 5; i++) rerender(ui({}));
    expect(screen.getByText(/You picked David Temple/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Assign to David' }));
    expect(onSave).toHaveBeenCalledWith({ uid: 'u2' });
  });

  it('starts fresh each time it is opened for a room', () => {
    const onSave = vi.fn();
    const ui = (z: typeof zone | null) => <RoomNameDialog zone={z} directory={people} current={{ uid: 'u1' }} onClose={() => undefined} onSave={onSave} />;
    const { rerender } = render(ui(zone));
    expect(screen.getByText(/You picked Bright Temple/)).toBeTruthy();
    fireEvent.click(screen.getByText('David Temple'));
    rerender(ui(null)); // closed
    rerender(ui(zone)); // opened again
    expect(screen.getByText(/You picked Bright Temple/)).toBeTruthy();
  });
});
