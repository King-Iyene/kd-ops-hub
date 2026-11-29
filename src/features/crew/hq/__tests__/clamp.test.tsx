import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ClampedText } from '../../components/ClampedText';
import { splitBanner } from '../logic';

const long = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of a long message.`).join('\n');

describe('ClampedText: at most N lines, with a visible Show more / Show less', () => {
  it('a short text is shown whole with no button', () => {
    render(<ClampedText text="Short and sweet." lines={5} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Short and sweet.').getAttribute('data-clamped')).toBe('false');
  });

  it('a long text is clamped to the line count, with a button that expands it and collapses it again', () => {
    render(<ClampedText text={long} lines={5} />);
    const p = screen.getByText(/Line 1 of/);
    expect(p.getAttribute('data-clamped')).toBe('true');
    expect(p.style.webkitLineClamp || p.getAttribute('style')).toMatch(/5/);
    const btn = screen.getByRole('button', { name: /Show more/ });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(p.getAttribute('data-clamped')).toBe('false');
    expect(p.getAttribute('style') ?? '').not.toMatch(/line-clamp/);
    expect(screen.getByRole('button', { name: /Show less/ }).getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Show less/ }));
    expect(p.getAttribute('data-clamped')).toBe('true');
  });

  it('never uses an inner scroll box, whatever the length', () => {
    const { container } = render(<ClampedText text={long} lines={5} />);
    expect(container.querySelector('[class*="overflow-auto"], [class*="overflow-y-auto"], [class*="overflow-scroll"]')).toBeNull();
  });

  it('can be controlled by a parent', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<ClampedText text={long} lines={3} expanded={false} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: /Show more/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<ClampedText text={long} lines={3} expanded onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: /Show less/ })).toBeTruthy();
  });
});

describe('the pop-up banner split', () => {
  it('uses the first line as the headline and the rest as the preview', () => {
    expect(splitBanner('Payroll is ready\nThe batch has 14 people.\nNeeds your approval.')).toEqual({ headline: 'Payroll is ready', rest: 'The batch has 14 people.\nNeeds your approval.' });
  });
  it('a single line is all headline', () => {
    expect(splitBanner('  Just one line  ')).toEqual({ headline: 'Just one line', rest: '' });
  });
});
