import { describe, expect, it } from 'vitest';
import { branchFor, engineerExecutorPrompt, prUrlOf } from './crew-daemon.mjs';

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
