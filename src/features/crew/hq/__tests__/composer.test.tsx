import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fitSize } from '../../chatImages';
import { Composer } from '../Composer';

vi.mock('@/lib/supabase', () => ({ supabase: { auth: {}, storage: {} } }));

function Harness({ onSubmit }: { onSubmit: (files: File[], done: () => void) => void }) {
  const [v, setV] = useState('');
  return <Composer ariaLabel="Say it" value={v} onChange={setV} onSubmit={onSubmit} />;
}

describe('the Crew typing box', () => {
  it('Enter sends, Shift+Enter is a new line and sends nothing', () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    const box = screen.getByLabelText('Say it');
    fireEvent.change(box, { target: { value: 'line one' } });
    fireEvent.keyDown(box, { key: 'Enter', shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
  it('keeps Send off until there is text or a picture', () => {
    render(<Harness onSubmit={vi.fn()} />);
    const send = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Say it'), { target: { value: 'hi' } });
    expect(send.disabled).toBe(false);
  });
  it('attaches a pasted picture as a small thumbnail and sends it with the message; a non-picture is ignored', () => {
    const onSubmit = vi.fn();
    render(<Harness onSubmit={onSubmit} />);
    const box = screen.getByLabelText('Say it');
    const png = new File(['x'], 'shot.png', { type: 'image/png' });
    const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' });
    fireEvent.paste(box, { clipboardData: { files: [pdf] } });
    expect(screen.queryByLabelText('Pictures to send')).toBeNull();
    fireEvent.paste(box, { clipboardData: { files: [png] } });
    expect(screen.getByLabelText('Pictures to send').querySelectorAll('li')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));   // a picture alone is enough to send
    expect(onSubmit).toHaveBeenCalledWith([png], expect.any(Function));
  });
  it('takes at most 4 pictures and lets one be removed', () => {
    render(<Harness onSubmit={vi.fn()} />);
    const box = screen.getByLabelText('Say it');
    const f = (n: number) => new File(['x'], `p${n}.png`, { type: 'image/png' });
    fireEvent.paste(box, { clipboardData: { files: [f(1), f(2), f(3), f(4), f(5)] } });
    expect(screen.getByLabelText('Pictures to send').querySelectorAll('li')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Remove p1.png' }));
    expect(screen.getByLabelText('Pictures to send').querySelectorAll('li')).toHaveLength(3);
  });
});

describe('shrinking pictures', () => {
  it('keeps the longest side within the limit and never enlarges', () => {
    expect(fitSize(3200, 1600)).toEqual({ w: 1600, h: 800 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitSize(0, 0)).toEqual({ w: 1, h: 1 });
  });
});
