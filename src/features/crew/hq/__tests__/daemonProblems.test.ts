import { describe, expect, it } from 'vitest';
import type { DaemonHealth } from '../../useCrew';
import { headline, problemsOf } from '../daemonProblems';

const ok: DaemonHealth = { reported: true, seconds_ago: 30, host: 'KING-PC', commit: 'abc1234', pcs: ['KING-PC'], queue: { waiting: 0, oldest_minutes: 0, failed_24h: 0 }, events: [], limit: null,
  agents: [{ slug: 'cfo', name: 'Hale Stone', state: 'ok' }, { slug: 'finance_head', name: 'Charles Bennett', state: 'ok' }] };
const with_ = (o: Partial<DaemonHealth>): DaemonHealth => ({ ...ok, ...o });
const ids = (h: DaemonHealth) => problemsOf(h).map((p) => p.id);

describe('what the daemon reports becomes plain problems', () => {
  it('nothing wrong: an empty list and no headline', () => {
    expect(problemsOf(ok)).toEqual([]);
    expect(headline(problemsOf(ok))).toBeNull();
  });
  it('no PC has ever reported, and a PC that went quiet', () => {
    expect(ids({ reported: false })).toEqual(['none']);
    const off = problemsOf(with_({ seconds_ago: 7200 }));
    expect(off[0].id).toBe('off');
    expect(off[0].why).toContain('off or asleep');
  });
  it('a PC that went quiet is told the easy way back: wait for the automatic restart, or double-click the desktop shortcut', () => {
    const off = problemsOf(with_({ seconds_ago: 7200 }))[0];
    expect(off.fix).toContain('restart by themselves');
    expect(off.fix).toContain('Start KD Ops agents');
  });
  it('a reached Claude plan limit says when it resets and what to do', () => {
    const resets = new Date(Date.now() + 3 * 3600_000).toISOString();
    const p = problemsOf(with_({ limit: { at: new Date().toISOString(), resets_at: resets, text: 'Claude AI usage limit reached' } }))[0];
    expect(p.id).toBe('limit');
    expect(p.severity).toBe('red');
    expect(p.why).toContain('resets at');
    expect(p.fix).toContain('other Claude account');
    expect(p.detail).toBe('Claude AI usage limit reached');
  });
  it('a limit whose reset time has passed is not an alarm: it says it reset and the agents carry on by themselves', () => {
    const p = problemsOf(with_({ limit: { at: new Date(Date.now() - 3600_000).toISOString(), resets_at: new Date(Date.now() - 60_000).toISOString(), text: 'You’ve hit your 5-hour limit' } }))[0];
    expect(p.id).toBe('limit');
    expect(p.severity).toBe('amber');
    expect(p.title).toContain('has reset');
    expect(p.why).toContain('on their own');
  });
  it('a limit with no reset time says the agents try again every 10 minutes', () => {
    const p = problemsOf(with_({ limit: { at: new Date().toISOString(), resets_at: null, text: 'limit' } }))[0];
    expect(p.severity).toBe('red');
    expect(p.why).toContain('every 10 minutes');
  });
  it('names the agent with a rejected key or a missing key, only while the PC is connected', () => {
    const p = problemsOf(with_({ agents: [{ slug: 'finance_head', name: 'Charles Bennett', state: 'rejected' }, { slug: 'marketing_head', name: 'Charlotte Reeves', state: 'missing' }] }));
    expect(p.map((x) => x.title)).toEqual(['Charles’s key is rejected', 'Charlotte has no key on the computer']);
    expect(ids(with_({ seconds_ago: 7200, agents: [{ slug: 'finance_head', name: 'Charles Bennett', state: 'rejected' }] }))).toEqual(['off']);
  });
  it('spots two PCs and a stuck queue', () => {
    expect(ids(with_({ pcs: ['KING-PC', 'LAPTOP-2'] }))).toContain('two-pcs');
    expect(ids(with_({ queue: { waiting: 3, oldest_minutes: 40, failed_24h: 0 } }))).toContain('stuck');
    expect(ids(with_({ queue: { waiting: 3, oldest_minutes: 5, failed_24h: 0 } }))).not.toContain('stuck');
    expect(ids(with_({ queue: { waiting: 0, oldest_minutes: 0, failed_24h: 2 } }))).toContain('failed');
  });
  it('explains each kind of event, groups repeats, and keeps the real message as detail', () => {
    const at = new Date().toISOString();
    const p = problemsOf(with_({ events: [
      { at, kind: 'connector', text: 'hale: MCP server ZohoMCP is not connected' },
      { at, kind: 'network', text: 'could not reach the gateway: fetch failed' },
      { at, kind: 'network', text: 'could not reach the gateway: fetch failed' },
      { at, kind: 'missing', text: 'could not start Claude Code: spawn claude ENOENT' },
      { at, kind: 'disk', text: 'ENOSPC' }, { at, kind: 'login', text: 'Not logged in' }, { at, kind: 'update', text: 'auto-update skipped' },
    ] }));
    const by = (k: string) => p.find((x) => x.id.startsWith(`ev-${k}-`))!;
    expect(by('connector').why).toContain('own connectors');
    expect(by('network').count).toBe(2);
    expect(by('missing').fix).toContain('Set up a computer');
    expect(by('disk').severity).toBe('red');
    expect(by('login').fix).toContain('Sign in again');
    expect(by('update').severity).toBe('amber');
    expect(by('connector').detail).toContain('ZohoMCP');
  });
  it('does not say the same limit or key twice', () => {
    const at = new Date().toISOString();
    const p = problemsOf(with_({ limit: { at, resets_at: null, text: 'limit' }, events: [{ at, kind: 'limit', text: 'hale: limit' }],
      agents: [{ slug: 'finance_head', name: 'Charles Bennett', state: 'rejected' }] }));
    expect(p.filter((x) => x.id === 'limit')).toHaveLength(1);
    expect(p.filter((x) => x.id.startsWith('ev-limit'))).toHaveLength(0);
  });
});
