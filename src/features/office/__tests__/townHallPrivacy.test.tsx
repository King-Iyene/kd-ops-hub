import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: vi.fn().mockResolvedValue({ data: { iceServers: [] } }) }, channel: vi.fn(), removeChannel: vi.fn() },
}));

import { useCalls } from '../calls/useCalls';
import type { Spot } from '../calls/rules';

// A pretend browser connection that records what is sent on it.
const senders: { track: unknown; replaceTrack: ReturnType<typeof vi.fn> }[] = [];
class FakePC {
  connectionState = 'new';
  signalingState = 'stable';
  iceConnectionState = 'new';
  remoteDescription = null;
  onicecandidate: unknown; onnegotiationneeded: unknown; ontrack: unknown; onconnectionstatechange: unknown; oniceconnectionstatechange: unknown;
  addTrack(track: unknown) { const s = { track, replaceTrack: vi.fn().mockResolvedValue(undefined) }; senders.push(s); return s; }
  addTransceiver() { const s = { track: null, replaceTrack: vi.fn().mockResolvedValue(undefined) }; senders.push(s); return { sender: s }; }
  getSenders() { return senders; }
  getStats() { return Promise.resolve(new Map()); }
  setLocalDescription() { return Promise.resolve(); }
  close() { /* nothing */ }
  restartIce() { /* nothing */ }
}
class FakeAudioContext {
  createMediaStreamSource() { return { connect: () => undefined, disconnect: () => undefined }; }
  createAnalyser() { return { fftSize: 0, getByteTimeDomainData: () => undefined, disconnect: () => undefined }; }
  close() { return Promise.resolve(); }
}
const track = { kind: 'audio', enabled: true, readyState: 'live', id: 'mic1', stop: vi.fn() };
const stream = () => ({ getAudioTracks: () => [track], getTracks: () => [track], getVideoTracks: () => [], addTrack: () => undefined, removeTrack: () => undefined });

beforeEach(() => {
  vi.useFakeTimers();
  senders.length = 0;
  Object.assign(globalThis, { RTCPeerConnection: FakePC, AudioContext: FakeAudioContext, MediaStream: function () { return stream(); } });
  (globalThis as unknown as { Audio: unknown }).Audio = function () { return { play: () => Promise.resolve(), pause: () => undefined, volume: 1 }; };
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn().mockResolvedValue(stream()), enumerateDevices: async () => [], addEventListener: () => undefined, removeEventListener: () => undefined }, configurable: true });
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('while somebody speaks to the whole office, an audience member sends nothing back', () => {
  it('stops my voice going to the speaker even from a private meeting room, and puts it back when the town hall ends', async () => {
    const speaker: Spot = { x: 50, y: 33, room: 'auditorium', live: true };
    let other: Spot = speaker;
    const me: Spot = { x: 5, y: 5, room: 'meeting-1' };
    const { result } = renderHook(() => useCalls({
      meId: 'a', spaceId: 's1', roster: [], peerIds: () => ['b'], lookup: () => other, self: () => other.live ? me : { ...me, room: null }, send: () => undefined, setHandler: () => undefined,
    }));
    await act(async () => { await result.current.join(); });
    await act(async () => { await result.current.toggleMic(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(900); });
    // a connection to the speaker exists, and my voice on it was switched off
    expect(senders.length).toBeGreaterThan(0);
    const voice = senders[0];
    expect(voice.replaceTrack).toHaveBeenCalledWith(null);
    // the town hall ends: we are next to each other in the open, so the connection stays and my voice goes back on
    other = { x: 5.5, y: 5, room: null };
    await act(async () => { await vi.advanceTimersByTimeAsync(900); });
    expect(voice.replaceTrack).toHaveBeenLastCalledWith(track);
  });
});
