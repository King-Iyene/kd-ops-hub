import type { KeyboardEvent } from 'react';

/** The same rule in every message box: Enter sends, Shift+Enter is a new line (and Enter while an input method is composing text does nothing). */
export function enterToSend(send: () => void, canSend = true) {
  return (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (canSend) send();
  };
}
