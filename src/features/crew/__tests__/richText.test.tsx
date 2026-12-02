import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { hasStructure, parseBlocks } from '../richTextParse';
import { ClampedText } from '../components/ClampedText';

const debts = [
  '**Debts to pay**',
  '| Creditor | Owed (NGN) | Due |',
  '|---|---|---|',
  '| PAYE Aug | 226,898 | 10 Sep |',
  '| Pension Aug | 495,927 | overdue |',
  '',
  '- Pay payroll first',
  '- Then statutory arrears',
  '',
  '1) Send me the balances',
  '2) Confirm path A',
  '',
  'Sources: KDS Finances, as of 2 Dec.',
].join('\n');

describe('parseBlocks', () => {
  it('finds a heading, a table, a list, a numbered list and a paragraph, in order', () => {
    const b = parseBlocks(debts);
    expect(b.map((x) => x.kind)).toEqual(['h', 'table', 'ul', 'ol', 'p']);
    const t = b[1] as Extract<(typeof b)[number], { kind: 'table' }>;
    expect(t.head).toEqual(['Creditor', 'Owed (NGN)', 'Due']);
    expect(t.rows).toEqual([['PAYE Aug', '226,898', '10 Sep'], ['Pension Aug', '495,927', 'overdue']]);
  });
  it('a pipe line with no rule row under it is just text, not a table', () => {
    expect(parseBlocks('| not | a table |').map((x) => x.kind)).toEqual(['p']);
  });
  it('plain prose has no structure and is left alone', () => {
    expect(hasStructure('Boss, done. New card: Access 8298 NGN 50,000.')).toBe(false);
    expect(hasStructure('- one')).toBe(true);
    expect(hasStructure('1) one')).toBe(true);
  });
  it('never produces anything but text: markup in a message stays literal', () => {
    const { container } = render(<ClampedText text={'- <img src=x onerror=alert(1)>\n- ok'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});

describe('ClampedText with an arranged message', () => {
  it('renders a real table, bold, and lists', () => {
    const { container } = render(<ClampedText text={debts} lines={50} />);
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelectorAll('tbody tr').length).toBe(2);
    expect(container.querySelectorAll('ul li').length).toBe(2);
    expect(container.querySelectorAll('ol li').length).toBe(2);
    expect(screen.getByText('Debts to pay').tagName).toBe('P');
  });
  it('right-aligns the figures', () => {
    render(<ClampedText text={debts} lines={50} />);
    expect(screen.getByText('226,898').className).toContain('text-right');
  });
  it('keeps a plain message as one paragraph', () => {
    const { container } = render(<ClampedText text="Short and sweet." />);
    expect(container.querySelector('[data-rich]')).toBeNull();
    expect(screen.getByText('Short and sweet.').tagName).toBe('P');
  });
});
