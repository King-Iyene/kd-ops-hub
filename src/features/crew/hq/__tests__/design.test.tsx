import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Chip, DensityToggle, EmptyState } from '../ui';
import { statusTone, riskTone } from '../tones';

// ── the colour tokens must stay readable in both themes ─────────────────────────────────────────────────────────────────────────────────────
const css = readFileSync(resolve(process.cwd(), 'src/features/crew/hq/hq.css'), 'utf8');
const block = (selector: string) => { const i = css.indexOf(selector); return css.slice(i, css.indexOf('}', i)); };
const token = (b: string, name: string): [number, number, number] => {
  const m = new RegExp(`--hq-${name}:\\s*(\\d+)\\s+(\\d+)%\\s+(\\d+)%`).exec(b);
  if (!m) throw new Error('token ' + name);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};
const rgb = ([h, s, l]: [number, number, number]) => { const S = s / 100, L = l / 100; const k = (n: number) => (n + h / 30) % 12; const a = S * Math.min(L, 1 - L); const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map((x) => Math.round(x * 255)) as [number, number, number]; };
const lum = (c: number[]) => { const v = c.map((x) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : ((y + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a: number[], b: number[]) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const mix = (fg: number[], bg: number[], a: number) => fg.map((v, i) => Math.round(v * a + bg[i] * (1 - a)));
const SURFACE = { light: rgb([0, 0, 100]), dark: rgb([240, 28, 14]) };   // the glass over the office, as an opaque stand-in: white in the light theme, deep dusk in the dark one

describe('status colours: text in the colour is at least 4.5:1 on the card and on its own tint, in both themes', () => {
  for (const theme of ['light', 'dark'] as const) {
    const b = theme === 'light' ? block('.crew-hq {') : block('html.dark .crew-hq {');
    for (const name of ['ok', 'warn', 'risk', 'meet', 'idle', 'signal-ink']) {
      it(`${name} (${theme})`, () => {
        const fg = rgb(token(b, name));
        expect(ratio(fg, SURFACE[theme])).toBeGreaterThanOrEqual(4.5);
        expect(ratio(fg, mix(fg, SURFACE[theme], 0.14))).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});

describe('one meaning per colour', () => {
  it('maps status and risk to the same tones everywhere', () => {
    expect(statusTone('idle')).toBe('ok');
    expect(statusTone('working')).toBe('signal');
    expect(statusTone('waiting_approval')).toBe('warn');
    expect(statusTone('meeting')).toBe('meet');
    expect(statusTone('offline')).toBe('neutral');
    expect([riskTone('low'), riskTone('medium'), riskTone('high')]).toEqual(['ok', 'warn', 'risk']);
  });
});

// ── shared primitives ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('EmptyState', () => {
  it('is one line of title, optionally one line of text, and at most one action', () => {
    const onClick = vi.fn();
    render(<EmptyState title="Nothing here" action={<button type="button" onClick={onClick}>Do the thing</button>}>One short reason.</EmptyState>);
    expect(screen.getByText('Nothing here')).toBeTruthy();
    expect(screen.getByText('One short reason.')).toBeTruthy();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('works with just a title', () => {
    render(<EmptyState title="No one matches" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('DensityToggle', () => {
  it('marks the current density and reports a change', () => {
    const onChange = vi.fn();
    render(<DensityToggle value="comfortable" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'comfortable' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'compact' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'compact' }));
    expect(onChange).toHaveBeenCalledWith('compact');
  });
});

describe('Chip', () => {
  it('carries its tone as an attribute the stylesheet colours', () => {
    render(<Chip tone="warn">Waiting</Chip>);
    expect(screen.getByText('Waiting').getAttribute('data-tone')).toBe('warn');
  });
});
