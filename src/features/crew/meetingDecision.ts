/** Pure helpers for answering the "Needs your decision" part of meeting minutes. */

const MAX_ANSWER = 600;
const MAX_BODY = 3500;

/** The one-tap answers offered under each question. */
export const QUICK_ANSWERS = [
  { label: 'As you recommend', text: 'Yes, go with your recommendation.' },
  { label: 'No, hold it', text: 'No. Hold it and do not proceed.' },
] as const;

/**
 * The message the owner's answers become. Only the questions that were answered are included; returns null when nothing was answered.
 * It ends by telling the executives what to do with the answers, so the reply is an instruction and not a chat line.
 */
export function decisionBody(topic: string, questions: string[], answers: string[]): string | null {
  const lines: string[] = [];
  questions.forEach((q, i) => {
    const a = (answers[i] ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_ANSWER);
    if (a) lines.push(`${i + 1}) ${q.trim()}\nMy decision: ${a}`);
  });
  if (lines.length === 0) return null;
  const head = `My decisions on the meeting "${topic.trim()}":`;
  const tail = 'Act on these now. Where a decision needs a change, put it in my To-Do as a proposal; tell me one line on what you did.';
  return `${head}\n\n${lines.join('\n\n')}\n\n${tail}`.slice(0, MAX_BODY);
}

/** Who gets the answers: the chair, and every executive who holds an action item in the minutes. Unique ids, chair first; unknown people are skipped. */
export function decisionRecipients(chairId: string, actionItemSlugs: string[], bySlug: Map<string, { id: string }>): string[] {
  const out: string[] = [];
  const add = (id: string | undefined) => { if (id && !out.includes(id)) out.push(id); };
  add(chairId);
  for (const s of actionItemSlugs) add(bySlug.get(s)?.id);
  return out;
}
