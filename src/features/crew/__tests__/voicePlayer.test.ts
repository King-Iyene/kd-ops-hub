import { describe, expect, it } from 'vitest';
import { estimateSeconds, splitSentences } from '../voicePlayer';

describe('splitSentences', () => {
  it('splits a message into sentences', () => {
    expect(splitSentences('PAYE is due on 10 December. Charles needs the bank balance! Can you send it to me today please?')).toEqual([
      'PAYE is due on 10 December.', 'Charles needs the bank balance!', 'Can you send it to me today please?',
    ]);
  });
  it('joins a very short sentence to the one before', () => {
    expect(splitSentences('Do you approve the patch this week? Yes. Then it ships on Friday afternoon.')).toEqual([
      'Do you approve the patch this week? Yes.', 'Then it ships on Friday afternoon.',
    ]);
  });
  it('drops marks, links and ids so they are not read out', () => {
    const out = splitSentences('**Card** a3f36ba8-1111-2222-3333-444444444444 is at https://x.test/a. Done here today.');
    expect(out.join(' ')).not.toMatch(/\*|https|444444/);
  });
  it('keeps a long message whole (not cut at 900 characters)', () => {
    const long = Array.from({ length: 80 }, (_, i) => `Sentence number ${i} is here.`).join(' ');
    expect(splitSentences(long).length).toBe(80);
  });
  it('is empty for nothing', () => { expect(splitSentences('   ')).toEqual([]); });
});

describe('estimateSeconds', () => {
  it('is at least one second and grows with the words', () => {
    expect(estimateSeconds([])).toBe(1);
    expect(estimateSeconds(['one two three four five six seven eight nine ten'])).toBe(4);
  });
});
