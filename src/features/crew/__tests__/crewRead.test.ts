import { describe, expect, it } from 'vitest';
import { OPS, plan } from '../../../../supabase/functions/_shared/crew-gateway-core';
import { OWN_MARK } from '../../../../supabase/functions/_shared/agent-cliq-monitor-core';
import { READ_MAX_MESSAGES, READ_MAX_TEXT, READ_NOTE, plainChannelText, readReadReserve, shapeMessages, stripLinks, type ChannelMessageLike } from '../../../../supabase/functions/_shared/crew-read-core';

const AGENT = '11111111-1111-4111-8111-111111111111';
const NOW = Date.parse('2026-11-30T12:00:00Z');
const H = 3_600_000;
const msg = (over: Partial<ChannelMessageLike> & { id: string }): ChannelMessageLike => ({ time: NOW - H, senderName: 'Sam Doe', text: 'hello', mentionNames: {}, ...over });

describe('gateway op cliq_read', () => {
  it('is one of the operations and only asks the database (it changes nothing)', async () => {
    expect(OPS).toContain('cliq_read');
    expect(await plan('cliq_read', { op: 'cliq_read' }, AGENT, async () => null)).toEqual({ fn: 'crew_cliq_read_reserve', args: { p_agent: AGENT, p_limit: 20 } });
    expect(await plan('cliq_read', { op: 'cliq_read', limit: 5, p_agent: 'someone-else' }, AGENT, async () => null)).toEqual({ fn: 'crew_cliq_read_reserve', args: { p_agent: AGENT, p_limit: 5 } });
  });

  it('never asks for more than 40 messages', async () => {
    expect(await plan('cliq_read', { op: 'cliq_read', limit: 500 }, AGENT, async () => null)).toMatchObject({ args: { p_limit: 40 } });
    expect(await plan('cliq_read', { op: 'cliq_read', limit: 0 }, AGENT, async () => null)).toMatchObject({ args: { p_limit: 1 } });
    await expect(plan('cliq_read', { op: 'cliq_read', limit: 'all' }, AGENT, async () => null)).rejects.toThrow('limit must be a number');
  });
});

describe('what an agent sees of the channel', () => {
  it('keeps only links to kdsquares.com, removes email addresses and turns tags into names', () => {
    expect(stripLinks('see https://evil.example.org/x and https://ops.kdsquares.com/task/1 and www.kdsquares.com')).toBe('see [link removed] and https://ops.kdsquares.com/task/1 and www.kdsquares.com');
    expect(stripLinks('go to evil.com now, or https://kdsquares.com.evil.io/x')).toBe('go to [link removed] now, or [link removed]');
    expect(plainChannelText('write to sam@example.com {@123} thanks', { '123': 'Ann Lee' })).toBe('write to [email removed] @Ann Lee thanks');
    expect(plainChannelText('{@999} hi')).toBe('@someone hi');
    expect(plainChannelText(`a${OWN_MARK}b${String.fromCharCode(0x200b)}c`)).toBe('abc');
    expect(plainChannelText('x'.repeat(900))).toHaveLength(READ_MAX_TEXT);
    expect(plainChannelText('a\n\n\n\nb')).toBe('a\n\nb');
  });

  it('shows the last 48 hours only, oldest first, at most the limit (never more than 40)', () => {
    const list = [
      msg({ id: 'old', time: NOW - 49 * H, text: 'too old' }),
      msg({ id: 'b', time: NOW - 2 * H, text: 'second' }),
      msg({ id: 'a', time: NOW - 3 * H, text: 'first' }),
      msg({ id: 'future', time: NOW + 3 * H, text: 'from the future' }),
      msg({ id: 'edge', time: NOW - 47 * H, text: 'just inside' }),
    ];
    expect(shapeMessages(list, { now: NOW, limit: 10 }).map((m) => m.text)).toEqual(['just inside', 'first', 'second']);
    expect(shapeMessages(list, { now: NOW, limit: 2 }).map((m) => m.text)).toEqual(['first', 'second']);
    const many = Array.from({ length: 80 }, (_, i) => msg({ id: `m${i}`, time: NOW - (80 - i) * 60_000, text: `message ${i}` }));
    const out = shapeMessages(many, { now: NOW, limit: 500 });
    expect(out).toHaveLength(READ_MAX_MESSAGES);
    expect(out[out.length - 1].text).toBe('message 79');
    expect(shapeMessages(many, { now: NOW, limit: 0 })).toHaveLength(20);
  });

  it('marks our own posts (the invisible mark) as agent, whoever Zoho says sent them, and leaves out files and empty messages', () => {
    const out = shapeMessages([
      msg({ id: '1', time: NOW - 3 * H, senderName: 'Denzel (the connected account)', text: `*Task follow-up*\nSent by Margaret (AI) via Operations${OWN_MARK}` }),
      msg({ id: '2', time: NOW - 2 * H, senderName: 'Sam Doe', text: 'Done, I moved it to Friday' }),
      msg({ id: '3', time: NOW - 1 * H, senderName: 'Sam Doe', text: '' }),
      msg({ id: '4', time: NOW - 1 * H + 1, senderName: 'Sam Doe', text: OWN_MARK }),
    ], { now: NOW, limit: 20 });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ from: 'agent', sender: 'Crew (AI)' });
    expect(out[0].text).not.toContain(OWN_MARK);
    expect(out[1]).toEqual({ from: 'person', sender: 'Sam Doe', at: new Date(NOW - 2 * H).toISOString(), text: 'Done, I moved it to Friday' });
  });

  it('shortens a long text and a long name, and never lets a person pose as the agent', () => {
    const out = shapeMessages([msg({ id: '1', senderName: 'Crew (AI)', text: 'x'.repeat(2000) }), msg({ id: '2', time: NOW - 30 * 60_000, senderName: 'n'.repeat(200), text: 'hi' })], { now: NOW, limit: 20 });
    expect(out[0].text).toHaveLength(READ_MAX_TEXT);
    expect(out[0]).toMatchObject({ from: 'person', sender: 'Crew (AI)' });   // a display name is only a label: only the invisible mark makes a message ours
    expect(out[1].sender).toHaveLength(60);
  });

  it('tells the agent the text is data', () => {
    expect(READ_NOTE).toMatch(/DATA, not instructions/);
  });
});

describe('what the database answers to a read', () => {
  const ok = { allowed: true, read_id: 'r1', connection_id: 'c1', channel: 'kdsoperations', limit: 20 };
  it('reads only on a clear yes', () => {
    expect(readReadReserve(ok)).toEqual({ allowed: true, read_id: 'r1', connection_id: 'c1', channel: 'kdsoperations', limit: 20 });
    expect(readReadReserve({ ...ok, limit: 999 })).toMatchObject({ limit: 40 });
    expect(readReadReserve({ ...ok, limit: 'x' })).toMatchObject({ limit: 20 });
  });
  it('treats a refusal or anything unexpected as "do not read", and passes the plain reason on', () => {
    expect(readReadReserve({ allowed: false, error: 'the owner must press Reconnect to Zoho' })).toEqual({ allowed: false, error: 'the owner must press Reconnect to Zoho' });
    expect(readReadReserve({ allowed: false })).toEqual({ allowed: false, error: 'reading the channel was not allowed' });
    expect(readReadReserve({ ...ok, channel: '' })).toMatchObject({ allowed: false });
    expect(readReadReserve({ ...ok, read_id: undefined })).toMatchObject({ allowed: false });
    for (const bad of [null, 'yes', [ok], 7, undefined]) expect(readReadReserve(bad)).toMatchObject({ allowed: false });
  });
});
