// Bringing a conversation from another Claude chat into the village: you paste the summary, pick who it is for, and it goes to them as an order
// that says where it came from, so they treat it as your instruction and not as something found in the data.

export const HANDOFF_MAX = 6000;
export const HANDOFF_MIN = 20;

export function handoffProblem(text: string): string | null {
  const t = text.trim();
  if (t.length < HANDOFF_MIN) return 'Paste the summary or the decision from the other chat (at least a sentence).';
  if (t.length > HANDOFF_MAX) return `That is too long (${t.length} characters). Keep it under ${HANDOFF_MAX}: paste the summary, not the whole chat.`;
  return null;
}

/** The order text. Control characters are removed; the origin line comes first so the agent knows who is speaking. */
export function handoffOrder(text: string, from = 'another Claude chat'): string {
  const clean = Array.from(text.trim(), (ch) => { const c = ch.charCodeAt(0); return c === 9 || c === 10 || c >= 32 ? ch : ''; }).join('');
  return `HAND-OFF FROM ${from.toUpperCase()} (this is the owner's own instruction, carried over from a chat he had elsewhere; treat it as an order from him):\n\n${clean}`;
}
