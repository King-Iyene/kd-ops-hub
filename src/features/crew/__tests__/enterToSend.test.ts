import { describe, expect, it, vi } from 'vitest';
import { enterToSend } from '../enterToSend';

const key = (o: Partial<{ key: string; shiftKey: boolean; isComposing: boolean }>) => ({ key: 'Enter', shiftKey: false, preventDefault: vi.fn(), nativeEvent: { isComposing: !!o.isComposing }, ...o }) as never;

describe('enterToSend: the same rule in every message box', () => {
  it('Enter sends and stops the new line', () => {
    const send = vi.fn(); const e = key({});
    enterToSend(send)(e);
    expect(send).toHaveBeenCalledTimes(1);
    expect((e as { preventDefault: () => void }).preventDefault).toHaveBeenCalled();
  });
  it('Shift+Enter is a new line: nothing is sent and nothing is stopped', () => {
    const send = vi.fn(); const e = key({ shiftKey: true });
    enterToSend(send)(e);
    expect(send).not.toHaveBeenCalled();
    expect((e as { preventDefault: () => void }).preventDefault).not.toHaveBeenCalled();
  });
  it('does not send while an input method is composing, for another key, or when sending is not allowed (but Enter still makes no new line)', () => {
    const send = vi.fn();
    enterToSend(send)(key({ isComposing: true }));
    enterToSend(send)(key({ key: 'a' }));
    const blocked = key({});
    enterToSend(send, false)(blocked);
    expect(send).not.toHaveBeenCalled();
    expect((blocked as { preventDefault: () => void }).preventDefault).toHaveBeenCalled();
  });
});
