import { describe, expect, it } from 'vitest';
import { accountConfigDir, keyState, mergeKeys, canFastForward, parseAuthStatus, branchFor, effortArgs, engineerExecutorPrompt, prUrlOf, promptFor, sweepDue, tierFor } from './crew-daemon.mjs';

const p = { id: 'ABCDEF12-3456', action: 'external.github', payload: { task: 'Fix the login button on /Auth page!', repo: 'King-Iyene/kd-ops-hub', paths_hint: ['src/auth'] } };

describe('engineer executor', () => {
  it('names the branch arthur/<slug> from the task and proposal id', () => {
    expect(branchFor(p)).toBe('arthur/fix-the-login-button-on-auth-page-abcdef');
    expect(branchFor({ id: 'x1', payload: { task: '###' } })).toBe('arthur/x1');
    expect(branchFor(p)).toMatch(/^arthur\/[a-z0-9-]+$/);
  });
  it('finds the pull request link', () => {
    expect(prUrlOf('Done. https://github.com/King-Iyene/kd-ops-hub/pull/512 opened')).toBe('https://github.com/King-Iyene/kd-ops-hub/pull/512');
    expect(prUrlOf('could not do it')).toBeNull();
  });
  it('tells the session the exact task, branch and the report step', () => {
    const t = engineerExecutorPrompt('engineering_head', p, 'arthur/x-abcdef');
    for (const s of ['CLAUDE.md', 'Fix the login button', 'git checkout -b arthur/x-abcdef', 'git push -u origin arthur/x-abcdef', 'gh pr create', 'Generated with Claude Code', 'report_done', '"ok":true', 'src/auth']) expect(t).toContain(s);
    expect(t).not.toContain('previous attempt');
    expect(engineerExecutorPrompt('engineering_head', p, 'arthur/x-abcdef', true)).toContain('previous attempt');
  });
});

describe('model tier by role (the KDOffice charter)', () => {
  const t = (slug, role) => tierFor({ slug, role: role ?? slug });
  it('puts Hale and Arthur on Sonnet with high effort', () => {
    expect(t('cfo')).toEqual({ model: 'claude-sonnet-5-5', effort: 'high' });
    expect(t('engineering_head')).toEqual({ model: 'claude-sonnet-5-5', effort: 'high' });
  });
  it('puts the other Heads on Sonnet with standard effort', () => {
    for (const s of ['finance_head', 'marketing_head', 'ndi_head', 'ops_head']) expect(t(s)).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
  });
  it('puts Edmund and Margaret on Haiku and sets no effort for them', () => {
    for (const s of ['controller', 'people_head']) {
      expect(t(s).model).toBe('claude-haiku-5-5');
      expect(effortArgs(t(s))).toEqual([]);
    }
    expect(effortArgs(t('cfo'))).toEqual(['--effort', 'high']);
  });
  it('runs a routine sweep at the team level even for Hale', () => {
    expect(tierFor({ slug: 'cfo', role: 'sweep' })).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
  });
  it('uses the model and effort the dashboard sets (they come with the task), not its own settings', () => {
    expect(tierFor({ slug: 'finance_head', role: 'finance_head', model: 'claude-opus-5-5', effort: 'high' })).toEqual({ model: 'claude-opus-5-5', effort: 'high' });
    expect(tierFor({ slug: 'controller', role: 'controller', model: 'claude-sonnet-5-5', effort: 'low' })).toEqual({ model: 'claude-sonnet-5-5', effort: 'low' });
  });
  it('falls back for an agent whose effort is not set, and sets none for Haiku', () => {
    expect(tierFor({ slug: 'ops_head', model: 'claude-sonnet-5-5', effort: null })).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(tierFor({ slug: 'people_head', model: 'claude-haiku-5-5', effort: null })).toEqual({ model: 'claude-haiku-5-5', effort: '' });
    expect(effortArgs(tierFor({ slug: 'people_head', model: 'claude-haiku-5-5', effort: null }))).toEqual([]);
  });
  it('ignores a value that is not a Claude model id', () => {
    expect(tierFor({ slug: 'cfo', model: 'rm -rf', effort: 'high' }).model).toBe('claude-sonnet-5-5');
  });
  it('keeps a sweep at the team effort even for Hale on the dashboard\'s model', () => {
    expect(tierFor({ slug: 'cfo', role: 'sweep', model: 'claude-sonnet-5-5', effort: 'high' })).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
  });
});

describe('the inbox sweep rhythm', () => {
  const day = (h) => new Date(2026, 10, 30, h, 0, 0);
  it('runs once a day by default: not again the same day, yes the next morning', () => {
    expect(sweepDue(day(8).getTime(), day(15), 24 * 3600_000)).toBe(false);
    expect(sweepDue(day(8).getTime(), new Date(2026, 11, 1, 7, 5), 24 * 3600_000)).toBe(true);
    expect(sweepDue(0, day(8), 24 * 3600_000)).toBe(true);
  });
  it('still supports an hourly rhythm when asked for', () => {
    expect(sweepDue(day(8).getTime(), day(10), 3 * 3600_000)).toBe(false);
    expect(sweepDue(day(8).getTime(), day(11), 3 * 3600_000)).toBe(true);
  });
});

describe('Arthur reads SubSync too, read-only', () => {
  it('tells only Arthur where the two read-only copies are, and that changes are proposals', () => {
    const a = promptFor({ name: 'Arthur Hargreaves', slug: 'engineering_head', role: 'engineering_head', reason: 'audit', depth: 0 });
    expect(a).toMatch(/kd-ops-hub at .*repo-readonly/);
    expect(a).toMatch(/SubSync at .*subsync-readonly/);
    expect(a).toContain('read-only');
    expect(promptFor({ name: 'Henry Ashford', slug: 'ops_head', role: 'ops_head', reason: 'x', depth: 0 })).not.toContain('SubSync at');
  });
});

describe('Claude accounts on the PC', () => {
  const has = (...files) => (f) => files.some((n) => f.replace(/\\/g, '/').endsWith(n));
  it('uses the account folder for a valid key when that folder exists on the PC', () => {
    expect(accountConfigDir('second', 'C:/accounts', has('accounts/second'))).toBe('C:/accounts/second');
    expect(accountConfigDir('second', 'C:/accounts', has('accounts/main'))).toBeNull();
  });
  it('reads the sign-in state Claude Code reports, and treats anything unreadable as not signed in', () => {
    expect(parseAuthStatus('{"loggedIn":true,"email":"ndi@example.org"}')).toEqual({ signedIn: true, email: 'ndi@example.org' });
    expect(parseAuthStatus('{"loggedIn":false}')).toEqual({ signedIn: false, email: '' });
    expect(parseAuthStatus('not json')).toEqual({ signedIn: false, email: '' });
    expect(parseAuthStatus('')).toEqual({ signedIn: false, email: '' });
  });
  it('falls back to the normal login for no key, and refuses a key that could escape the folder', () => {
    expect(accountConfigDir(null, 'C:/accounts', () => true)).toBeNull();
    expect(accountConfigDir('../evil', 'C:/accounts', () => true)).toBeNull();
    expect(accountConfigDir('A B', 'C:/accounts', () => true)).toBeNull();
  });
});

describe('the daemon keeps itself up to date', () => {
  it('updates only when main is ahead of this checkout in a straight line', () => {
    expect(canFastForward('aaa', 'bbb', true)).toBe(true);
    expect(canFastForward('aaa', 'aaa', true)).toBe(false);
    expect(canFastForward('aaa', 'bbb', false)).toBe(false);
    expect(canFastForward('', 'bbb', true)).toBe(false);
  });
});

describe('a new keys file takes effect without a restart', () => {
  it('replaces a changed agent key, adds a new one, and ignores settings that are not keys', () => {
    const live = { KEY_CFO: 'old', KEY_OPS_HEAD: 'same', MODEL_TEAM: 'x' };
    const changed = mergeKeys(live, { KEY_CFO: 'new', KEY_OPS_HEAD: 'same', KEY_FINANCE_HEAD: 'fresh', MODEL_TEAM: 'y' });
    expect(changed.sort()).toEqual(['KEY_CFO', 'KEY_FINANCE_HEAD']);
    expect(live).toEqual({ KEY_CFO: 'new', KEY_OPS_HEAD: 'same', MODEL_TEAM: 'x', KEY_FINANCE_HEAD: 'fresh' });
  });
  it('leaves a key that is set in the real environment alone', () => {
    const live = { KEY_CFO: 'env' };
    expect(mergeKeys(live, { KEY_CFO: 'file' }, { KEY_CFO: 'env' })).toEqual([]);
    expect(live.KEY_CFO).toBe('env');
  });
});

describe('daemon health: what a failed key check means', () => {
  it('a 401 from the gateway is a rejected key; any other failure is only "error"', () => {
    expect(keyState(new Error('gateway 401: {"ok":false}'))).toBe('rejected');
    expect(keyState(new Error('gateway 500: boom'))).toBe('error');
    expect(keyState(new Error('fetch failed'))).toBe('error');
  });
});
