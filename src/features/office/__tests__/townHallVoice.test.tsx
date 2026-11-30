import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: vi.fn().mockResolvedValue({ data: { iceServers: [] } }) }, channel: vi.fn(), removeChannel: vi.fn() },
}));

import { useCalls } from '../calls/useCalls';

const getUserMedia = vi.fn();
const fakeTrack = () => ({ enabled: true, readyState: 'live', stop: vi.fn(), kind: 'audio' });
const fakeStream = (tracks: unknown[]) => {
  const list = [...tracks];
  return { getAudioTracks: () => list.filter((t) => (t as { kind: string }).kind === 'audio'), getTracks: () => list, getVideoTracks: () => [], addTrack: (t: unknown) => list.push(t), removeTrack: vi.fn() };
};

class FakeAudioContext {
  createMediaStreamSource() { return { connect: () => undefined, disconnect: () => undefined }; }
  createAnalyser() { return { fftSize: 0, getByteTimeDomainData: () => undefined, disconnect: () => undefined }; }
  close() { return Promise.resolve(); }
}

beforeEach(() => {
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  getUserMedia.mockReset();
  (globalThis as unknown as { MediaStream: unknown }).MediaStream = function () { return fakeStream([]); } as unknown;
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia, enumerateDevices: async () => [], addEventListener: () => undefined, removeEventListener: () => undefined }, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

const mount = () => renderHook(() => useCalls({
  meId: 'me', spaceId: 's1', roster: [], peerIds: () => [], lookup: () => null, self: () => ({ x: 0, y: 0, room: null }), send: () => undefined, setHandler: () => undefined,
}));

describe('voice for the town hall', () => {
  it('joining just to listen never asks for the microphone, and says voice is on', async () => {
    const { result } = mount();
    let ok = false;
    await act(async () => { ok = await result.current.join({ listenOnly: true }); });
    expect(ok).toBe(true);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(result.current.joined).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.micReady()).toBe(false);
  });

  it('a speaker whose microphone is blocked is told so, and the microphone is not reported as ready', async () => {
    getUserMedia.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    const { result } = mount();
    await act(async () => { await result.current.join(); });
    expect(result.current.joined).toBe(true); // can still listen
    let on = true;
    await act(async () => { on = await result.current.toggleMic(); });
    expect(on).toBe(false);
    expect(result.current.micReady()).toBe(false);
    expect(result.current.error).toMatch(/blocked/i);
  });

  it('a listener who joined only to listen can switch the microphone on later', async () => {
    const { result } = mount();
    await act(async () => { await result.current.join({ listenOnly: true }); });
    getUserMedia.mockResolvedValue(fakeStream([fakeTrack()]));
    let on = false;
    await act(async () => { on = await result.current.toggleMic(); });
    expect(on).toBe(true);
    expect(result.current.micReady()).toBe(true);
    expect(result.current.micOn).toBe(true);
  });

  it('joining twice is harmless and still reports voice on', async () => {
    const { result } = mount();
    await act(async () => { await result.current.join({ listenOnly: true }); });
    let again = false;
    await act(async () => { again = await result.current.join(); });
    expect(again).toBe(true);
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});
