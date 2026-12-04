import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HqBackdrop, timeOfDay } from '../HqBackdrop';
import { placeAgents, roomOf } from '../FloorMap';

describe('the floor: who is in which room', () => {
  it('puts each status in its own room', () => {
    expect(roomOf({ status: 'working' })).toBe('desks');
    expect(roomOf({ status: 'thinking' })).toBe('desks');
    expect(roomOf({ status: 'waiting_approval' })).toBe('door');
    expect(roomOf({ status: 'meeting' })).toBe('meeting');
    expect(roomOf({ status: 'idle' })).toBe('lounge');
    expect(roomOf({ status: 'offline' })).toBe('away');
    expect(roomOf({ status: 'walking' })).toBe('corridor');
  });
  it('a paused agent is away whatever the stored status says', () => {
    expect(roomOf({ status: 'working' }, true)).toBe('away');
  });
  it('places every agent exactly once', () => {
    const agents = [{ id: 'a', status: 'working' }, { id: 'b', status: 'idle' }, { id: 'c', status: 'meeting' }, { id: 'd', status: 'waiting_approval' }, { id: 'e', status: 'working' }] as never[];
    const placed = placeAgents(agents, new Set(['e']));
    expect(placed.desks.map((x: { id: string }) => x.id)).toEqual(['a']);
    expect(placed.away.map((x: { id: string }) => x.id)).toEqual(['e']);
    expect(Object.values(placed).flat()).toHaveLength(5);
  });
});

describe('the office backdrop', () => {
  it('follows the time of day', () => {
    expect([5, 7, 12, 18, 23].map(timeOfDay)).toEqual(['night', 'dawn', 'day', 'dusk', 'night']);
  });
  it('is only a picture: hidden from screen readers, with no controls in it', () => {
    render(<HqBackdrop />);
    const el = screen.getByTestId('hq-backdrop');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelectorAll('button, a, input').length).toBe(0);
    expect(el.querySelector('svg')).toBeTruthy();
  });
});
