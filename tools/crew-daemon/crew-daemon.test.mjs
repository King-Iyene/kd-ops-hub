import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import { webFireText, webFireRequest, webRoutineReady, onlineDispatchArgs, FINANCE_DEEP_DIVE, roleInitiative, isOwnerChat, waitingOnActive, accountConfigDir, filesToUpdate, hasLocalClone, sha256, COMPILE_REASON, morningReason, dueRoundSlot, roundReason, spaceFreeCall, allLimited, limitEnd, noConnectors, pickAccount, callCommand, callRules, deniedWork, classifyFailure, pushEvent, keyState, mergeKeys, canFastForward, parseAuthStatus, branchFor, effortArgs, engineerExecutorPrompt, prUrlOf, promptFor, sweepDue, tierFor, dueRoundSlots, acquireInstanceLock, parseResetText, limitsToSave, limitToReport, isAuthAnswer, settleAuth, planEnv, billingEnvFound, BILLING_ENV, HOUSE_RULES, isDeep } from './crew-daemon.mjs';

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

describe('what went wrong, in plain words', () => {
  it('a finished session that went fine is nothing to report', () => {
    expect(classifyFailure(0, { result: 'All done', is_error: false })).toBeNull();
  });
  it('recognises the Claude plan limit, with the time it resets when Claude says it', () => {
    const f = classifyFailure(1, { result: 'Claude AI usage limit reached|1796000000', is_error: true });
    expect(f.kind).toBe('limit');
    expect(f.resetsAt).toBe(new Date(1796000000 * 1000).toISOString());
    expect(classifyFailure(1, null, 'You have hit your weekly limit').kind).toBe('limit');
    expect(classifyFailure(1, null, 'API Error: 429 rate limit exceeded').kind).toBe('limit');
  });
  it('recognises a login problem, an overloaded Claude, and any other failure', () => {
    expect(classifyFailure(1, null, 'Not logged in. Please run /login').kind).toBe('login');
    expect(classifyFailure(1, null, 'API Error 529: overloaded').kind).toBe('busy');
    expect(classifyFailure(2, null, 'something broke').kind).toBe('failed');
    expect(classifyFailure(1, null, '').text).toContain('failed without a message');
  });
  it('recognises the other things that go wrong on a PC', () => {
    expect(classifyFailure(1, null, 'ENOSPC: no space left on device').kind).toBe('disk');
    expect(classifyFailure(1, null, "'claude' is not recognized as an internal or external command").kind).toBe('missing');
    expect(classifyFailure(1, null, 'MCP server ZohoMCP is not connected').kind).toBe('connector');
    expect(classifyFailure(1, null, 'getaddrinfo ENOTFOUND supabase.co').kind).toBe('network');
  });
  it('never lets a key into the list of problems', () => {
    const f = classifyFailure(1, null, 'boom Bearer abcdefghijklmnopqrstuvwxyz0123456789 and crew_' + 'a'.repeat(48));
    expect(f.text).not.toContain('abcdefghijklmnopqrstuvwxyz');
    expect(f.text).not.toMatch(/crew_a{20}/);
    expect(f.text).toContain('[key hidden]');
  });
  it('keeps the newest 20 and does not repeat the same line, only refreshes its time', () => {
    const list = [];
    pushEvent('failed', 'same', list); pushEvent('failed', 'same', list);
    expect(list).toHaveLength(1);
    for (let i = 0; i < 30; i++) pushEvent('info', 'n' + i, list);
    expect(list).toHaveLength(20);
    expect(list[0].text).toBe('n29');
  });
});

describe('a folder with a space in its name (G:/GitHub Repos/...)', () => {
  const spaced = 'G:/GitHub Repos/kd-ops-hub/tools/crew-daemon/crew-call.mjs';
  it('quotes the path in the command the agent is told to run, and allows every spelling of it', () => {
    expect(callCommand(spaced)).toBe(`node "${spaced}"`);
    expect(callRules(spaced)).toEqual([`Bash(node "${spaced}":*)`, `Bash(node '${spaced}':*)`, `Bash(node ${spaced}:*)`]);
  });
  it('leaves a path with no space exactly as it was', () => {
    const plain = 'C:/Users/KING/crew-daemon/crew-call.mjs';
    expect(callCommand(plain)).toBe(`node ${plain}`);
    expect(callRules(plain)).toEqual([`Bash(node ${plain}:*)`]);
  });
  it('tells every agent to run the gateway command the quoted way', () => {
    expect(promptFor({ name: 'Hale', slug: 'cfo', role: 'cfo', depth: 0, source: 'owner', reason: 'hi' })).toContain(callCommand());
  });
  it('reports a session whose commands were refused, even if it exited cleanly', () => {
    expect(deniedWork({ is_error: false, permission_denials: [{ tool_name: 'Bash', tool_input: { command: `node "${spaced}" '{"op":"whoami"}'` } }] })).toMatch(/refused by Claude Code.*crew-call/);
    expect(deniedWork({ permission_denials: [] })).toBeNull();
    expect(deniedWork(null)).toBeNull();
  });
});

describe('Claude limit failover', () => {
  const now = 1_000_000;
  it('keeps the wanted account while it has usage left', () => {
    expect(pickAccount('main', ['ndi'], new Map(), now)).toBe('main');
    expect(pickAccount(null, ['ndi'], new Map(), now)).toBeNull();
  });
  it('moves to another signed-in account when the wanted one is out of usage, and back to the PC login if that is free', () => {
    const m = new Map([['', now + 5000]]);
    expect(pickAccount(null, ['ndi'], m, now, true)).toBe('ndi');
    expect(pickAccount('ndi', ['ndi'], new Map([['ndi', now + 5000]]), now, true)).toBeNull();
  });
  it('does NOT switch account by itself unless automatic switching is turned on: the owner switches by hand', () => {
    expect(pickAccount(null, ['ndi'], new Map([['', now + 5000]]), now)).toBeNull();
    expect(pickAccount('ndi', ['main'], new Map([['ndi', now + 5000]]), now)).toBe('ndi');
  });
  it('waits while the account in use is out of usage', () => {
    expect(waitingOnActive('ndi', new Map([['ndi', now + 5000]]), now)).toBe(true);
    expect(waitingOnActive('ndi', new Map([['', now + 5000]]), now)).toBe(false);
    expect(waitingOnActive('ndi', new Map([['ndi', now + 5000]]), now + 6000)).toBe(false);
  });
  it('stays put when every account is out, and says so', () => {
    const m = new Map([['', now + 5000], ['ndi', now + 5000]]);
    expect(pickAccount('ndi', ['ndi'], m, now, true)).toBe('ndi');
    expect(allLimited(['ndi'], m, now)).toBe(true);
    expect(allLimited(['ndi'], new Map([['', now + 5000]]), now)).toBe(false);
    expect(allLimited(['ndi'], m, now + 6000)).toBe(false);
  });
  it('waits until the reset time Claude gave, at most about five hours, else 10 minutes', () => {
    expect(limitEnd(new Date(now + 3600_000).toISOString(), now)).toBe(now + 3600_000);
    expect(limitEnd(new Date(now + 99 * 3600_000).toISOString(), now)).toBe(now + 5 * 3600_000 + 600_000);
    expect(limitEnd(null, now)).toBe(now + 10 * 60_000);
  });
});

describe('which tasks leave the connectors out (cheaper)', () => {
  it('leaves them out for colleague chatter and nudges, keeps them for the owner, mail and money', () => {
    expect(noConnectors({ source: 'wake', reason: 'Unread messages are waiting for you: read your inbox and answer.' })).toBe(true);
    expect(noConnectors({ source: 'wake', reason: 'Hale Stone wrote to you: read your inbox and answer.' })).toBe(true);
    expect(noConnectors({ source: 'owner', reason: 'The owner wrote to you: read your inbox and answer him.' })).toBe(false);
    expect(noConnectors({ source: 'inbox_sweep', reason: 'INBOX SWEEP. Read the owner\'s Zoho Mail' })).toBe(false);
    expect(noConnectors({ source: 'wake', reason: 'Hale Stone wrote to you: check the bank alert mail' })).toBe(false);
    expect(noConnectors({ source: 'x', reason: 'WEEKLY SELF-REVIEW' })).toBe(true);
  });
});

describe('the gateway command path has no space', () => {
  const copies = [];
  const fs = { mkdirSync: () => undefined, copyFileSync: (a, b) => copies.push([a, b]) };
  it('copies crew-call.mjs to a space-free folder when the code folder has a space', () => {
    expect(spaceFreeCall('G:/GitHub Repos/kd-ops-hub/tools/crew-daemon/crew-call.mjs', 'C:/Users/KING/crew-work', fs)).toBe('C:/Users/KING/crew-work/crew-call.mjs');
    expect(copies[0]).toEqual(['G:/GitHub Repos/kd-ops-hub/tools/crew-daemon/crew-call.mjs', 'C:/Users/KING/crew-work/crew-call.mjs']);
  });
  it('leaves a path with no space alone, and falls back to the original if the copy fails or the new folder also has a space', () => {
    expect(spaceFreeCall('D:/code/crew-call.mjs', 'C:/x', fs)).toBe('D:/code/crew-call.mjs');
    const bad = { mkdirSync: () => { throw new Error('denied'); }, copyFileSync: () => undefined };
    expect(spaceFreeCall('G:/A B/crew-call.mjs', 'C:/work', bad)).toBe('G:/A B/crew-call.mjs');
    expect(spaceFreeCall('G:/A B/crew-call.mjs', 'C:/My Work', fs)).toBe('G:/A B/crew-call.mjs');
  });
});

describe('proactive rounds', () => {
  const at = (iso) => new Date(iso);   // local time
  it('is due on a weekday from the round hour, for four hours, until done', () => {
    expect(dueRoundSlot(at('2026-12-02T09:05:00'), {}, [9, 15])).toBe('2026-12-02@9');
    expect(dueRoundSlot(at('2026-12-02T12:59:00'), {}, [9, 15])).toBe('2026-12-02@9');
    expect(dueRoundSlot(at('2026-12-02T13:30:00'), {}, [9, 15])).toBeNull();
    expect(dueRoundSlot(at('2026-12-02T15:10:00'), { '2026-12-02@9': true }, [9, 15])).toBe('2026-12-02@15');
  });
  it('does not run twice for the same round, at weekends, before the hour, or when switched off', () => {
    expect(dueRoundSlot(at('2026-12-02T09:05:00'), { '2026-12-02@9': true }, [9])).toBeNull();
    expect(dueRoundSlot(at('2026-12-05T10:00:00'), {}, [9, 15])).toBeNull();   // Saturday
    expect(dueRoundSlot(at('2026-12-02T08:30:00'), {}, [9, 15])).toBeNull();
    expect(dueRoundSlot(at('2026-12-02T10:00:00'), {}, [])).toBeNull();
  });
  it('after the PC was off for hours, ONE round runs (the latest), and the missed hours are not replayed one after another', () => {
    const hours = [9, 10, 11, 12, 13, 14, 15, 16, 17];
    expect(dueRoundSlots(at('2026-12-02T16:10:00'), {}, hours)).toEqual(['2026-12-02@13', '2026-12-02@14', '2026-12-02@15', '2026-12-02@16']);
    expect(dueRoundSlot(at('2026-12-02T16:10:00'), {}, hours)).toBe('2026-12-02@16');
    const marked = Object.fromEntries(dueRoundSlots(at('2026-12-02T16:10:00'), {}, hours).map((k) => [k, true]));   // what starting that round writes down: every missed hour counts as done
    expect(dueRoundSlot(at('2026-12-02T16:10:00'), marked, hours)).toBeNull();
    expect(dueRoundSlot(at('2026-12-02T17:00:00'), marked, hours)).toBe('2026-12-02@17');   // the next hour still runs normally
    expect(dueRoundSlots(at('2026-12-05T16:10:00'), {}, hours)).toEqual([]);
  });
  it('tells every agent to speak up only about what is important, via their manager, and Hale to consolidate', () => {
    const r = roundReason('ops_head');
    expect(r).toContain('ONLY about what is IMPORTANT');
    expect(r).toContain('round: nothing important');
    expect(r).toContain('your manager');
    expect(roundReason('cfo')).toContain('ONE consolidated message');
    expect(r.length).toBeLessThan(3000);
  });
  it('rounds run without the connectors (cheaper)', () => {
    expect(noConnectors({ source: 'proactive', reason: roundReason('ops_head') })).toBe(true);
  });
});

describe('the Zoho Mail and WorkDrive connectors share tool names, so the prompt names them in full', () => {
  const task = (slug) => ({ name: 'Charles', slug, role: 'finance_head', depth: 0, source: 'owner', reason: 'hi' });
  it('tells mail readers the exact Zoho_Mail tool names and warns not to use the WorkDrive ones for mail', () => {
    const p = promptFor(task('finance_head'));
    expect(p).toContain('mcp__claude_ai_Zoho_Mail__ZohoMCP_listProducts');
    expect(p).toContain('mcp__claude_ai_Zoho_Mail__ZohoMCP_executeTool');
    expect(p).toContain('does NOT mean mail is missing');
  });
  it('names the WorkDrive connector tools in full too, and gives no mail tools to an agent without mail', () => {
    expect(promptFor(task('finance_head'))).toContain('mcp__claude_ai_Zoho_Workdrive__ZohoMCP_listProducts');
    expect(promptFor(task('engineering_head'))).not.toContain('mcp__claude_ai_Zoho_Mail__');
  });
});

describe('self-improvement comes first in every executive prompt', () => {
  const p = promptFor({ name: 'Hale', slug: 'cfo', role: 'cfo', depth: 0, source: 'owner', reason: 'hi' });
  it('tells every agent to save each correction as a lesson and never be told twice', () => {
    expect(p).toContain('SELF-IMPROVEMENT IS YOUR NUMBER ONE PRIORITY');
    expect(p).toContain('NEVER have to tell you the same thing twice');
    expect(p).toContain('op note, kind lesson');
    expect(p).toContain('"lessons" field of whoami');
  });
  it('comes before the company mandate, and every slug gets it', () => {
    expect(p.indexOf('SELF-IMPROVEMENT')).toBeLessThan(p.indexOf('MANDATE'));
    for (const slug of ['finance_head', 'controller', 'marketing_head', 'ndi_head', 'ops_head', 'people_head', 'engineering_head']) expect(promptFor({ name: 'X', slug, role: 'r', depth: 0, source: 'owner', reason: 'hi' })).toContain('SELF-IMPROVEMENT IS YOUR NUMBER ONE PRIORITY');
  });
});

describe('replacing a proposal', () => {
  it('tells every agent to withdraw the old proposal themselves and keep to what the owner said', () => {
    const p = promptFor({ name: 'Hale', slug: 'cfo', role: 'cfo', depth: 0, source: 'owner', reason: 'hi' });
    expect(p).toContain('REPLACING A PROPOSAL');
    expect(p).toContain('WITHDRAW the old one yourself');
    expect(p).toContain('never see two pending cards');
    expect(p).toContain('if he said do not delete, the new proposal must not delete');
  });
});

describe('one voice to the owner', () => {
  it('tells every agent to check what is already waiting for the owner before asking, and to settle things with a colleague first', () => {
    const p = promptFor({ name: 'Edmund', slug: 'controller', role: 'controller', depth: 0, source: 'owner', reason: 'hi' });
    expect(p).toContain('ONE VOICE TO THE OWNER');
    expect(p).toContain('{"op":"owner_open"}');
    expect(p).toContain('do NOT ask again');
    expect(p).toContain('Never send the owner the same thing in different words');
  });
});

describe('the Chief of Staff morning routine', () => {
  it('step 1 gathers from mail AND KDOps, confirms with the heads before asking the owner, and does not message him yet', () => {
    const r = morningReason('2026-12-01T00:00:00Z');
    expect(r).toContain('Zoho Mail');
    expect(r).toContain('KDOPS AND TRACKING');
    expect(r).toContain('time tracking');
    expect(r).toContain('CONFIRM WITH THE HEADS BEFORE YOU ASK THE OWNER');
    expect(r).toContain('Charles for money');
    expect(r).toContain('do NOT message the owner now');
    expect(r.length).toBeLessThan(3000);
  });
  it('step 2 compiles ONE brief from the heads\' answers and never asks what a head already answered', () => {
    expect(COMPILE_REASON).toContain('ONE brief');
    expect(COMPILE_REASON).toContain('Never ask the owner something a head already answered');
    expect(COMPILE_REASON).toContain('Nothing needs you today');
  });
});

describe('updating from the website (no Git)', () => {
  const a = sha256(Buffer.from('A')), b = sha256(Buffer.from('B'));
  const m = { version: 'v1', files: [{ name: 'crew-daemon.mjs', sha256: a }, { name: 'crew-call.mjs', sha256: b }] };
  it('downloads only the files that are new or different', () => {
    expect(filesToUpdate(m, { 'crew-daemon.mjs': a, 'crew-call.mjs': b })).toEqual([]);
    expect(filesToUpdate(m, { 'crew-daemon.mjs': a }).map((f) => f.name)).toEqual(['crew-call.mjs']);
    expect(filesToUpdate(m, { 'crew-daemon.mjs': 'x'.repeat(64), 'crew-call.mjs': b }).map((f) => f.name)).toEqual(['crew-daemon.mjs']);
  });
  it('refuses a manifest entry with a path, a bad name or a bad fingerprint, and copes with nonsense', () => {
    const bad = { files: [{ name: '../evil.mjs', sha256: a }, { name: 'ok.mjs', sha256: 'nothex' }, { name: 'sub/dir.mjs', sha256: a }, null] };
    expect(filesToUpdate(bad, {})).toEqual([]);
    expect(filesToUpdate(null, {})).toEqual([]);
  });
  it('knows whether a local copy of the code exists (Arthur reads online when it does not)', () => {
    expect(hasLocalClone('G:/code', (p) => p.replace(/\\/g, '/') === 'G:/code/.git')).toBe(true);   // Windows joins with a backslash
    expect(hasLocalClone('G:/none', () => false)).toBe(false);
  });
});

describe('asking a colleague wakes them', () => {
  it('the morning routine wakes each head it asks, and every prompt explains that a message alone does not wake anyone', () => {
    const r = morningReason('2026-12-01T00:00:00Z');
    expect(r).toContain('{"op":"wake","agent":"<their slug>"');
    expect(r.length).toBeLessThan(3000);
    expect(promptFor({ name: 'Hale', slug: 'cfo', role: 'cfo', depth: 0, source: 'owner', reason: 'hi' })).toContain('A message alone does not wake its reader');
  });
});

describe('Cliq reminders have no limit and escalate to the manager', () => {
  it('tells the posting agent there is no limit and to tag the manager when someone does not respond', () => {
    const p = promptFor({ name: 'Hale', slug: 'cfo', role: 'cfo', depth: 0, source: 'owner', reason: 'hi' });
    expect(p).toContain('There is NO limit on reminders');
    expect(p).toContain('tag their manager as well');
    expect(p).toContain('track time, be in the virtual office');
  });
});

describe('the agents never run twice on one PC', () => {
  const freePort = () => new Promise((resolve) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  it('the first copy holds the lock, a second copy is told it is one of ours and must stop', async () => {
    const port = await freePort();
    const first = await acquireInstanceLock(port);
    expect(first).toMatchObject({ ok: true, held: true });
    const second = await acquireInstanceLock(port);
    expect(second.ok).toBe(false);
    expect(second.holder).toMatch(/^kdops-crew-daemon pid=\d+$/);
    await first.close();
  });
  it('the lock is free again the moment the first copy ends, so a restart after an update or a crash is never refused', async () => {
    const port = await freePort();
    const first = await acquireInstanceLock(port);
    await first.close();
    const again = await acquireInstanceLock(port);
    expect(again).toMatchObject({ ok: true, held: true });
    await again.close();
  });
  it('does not stop because some other program uses that port: the agents must run rather than stay off', async () => {
    const port = await freePort();
    const other = createServer((s) => { s.end('hello from something else\n'); });
    await new Promise((r) => other.listen(port, '127.0.0.1', r));
    const r = await acquireInstanceLock(port);
    expect(r).toMatchObject({ ok: true, held: false });
    await new Promise((x) => other.close(x));
  });
});

describe('when a Claude account that ran out of usage may be used again', () => {
  it('reads "resets 2am (America/New_York)" as the next 2am there (winter: 7:00 UTC)', () => {
    const now = Date.parse('2026-12-02T00:08:30Z');   // 7:08pm on 1 Dec in New York
    expect(parseResetText("You've hit your 5-hour limit · resets 2am (America/New_York) · out of usage credits", now)).toBe('2026-12-02T07:00:00.000Z');
  });
  it('takes the same time tomorrow when today\'s has already passed, and handles minutes and pm', () => {
    const now = Date.parse('2026-12-02T09:00:00Z');   // 4am in New York: 2am has passed
    expect(parseResetText('resets 2am (America/New_York)', now)).toBe('2026-12-03T07:00:00.000Z');
    expect(parseResetText('limit resets 3:30pm (America/New_York)', Date.parse('2026-12-02T00:08:30Z'))).toBe('2026-12-02T20:30:00.000Z');
  });
  it('follows summer time (UTC-4) and treats 12am as midnight and 12pm as noon', () => {
    const now = Date.parse('2026-07-01T12:00:00Z');
    expect(parseResetText('resets 2am (America/New_York)', now)).toBe('2026-07-02T06:00:00.000Z');
    expect(parseResetText('resets 12am (UTC)', now)).toBe('2026-07-02T00:00:00.000Z');
    expect(parseResetText('resets 12pm (UTC)', Date.parse('2026-07-01T11:00:00Z'))).toBe('2026-07-01T12:00:00.000Z');
  });
  it('says nothing for text without a reset time or with a made-up time zone', () => {
    expect(parseResetText('something else went wrong')).toBeNull();
    expect(parseResetText('resets 2am (Not/AZone)')).toBeNull();
    expect(parseResetText('resets 13am (UTC)')).toBeNull();
    expect(parseResetText(undefined)).toBeNull();
  });
  it('the Claude limit message now carries its reset time, so the account is left alone until then (not retried every 20 minutes)', () => {
    const f = classifyFailure(1, null, "You've hit your 5-hour limit · resets 2am (America/New_York) · out of usage credits");
    expect(f.kind).toBe('limit');
    expect(f.resetsAt).toMatch(/^\d{4}-\d\d-\d\dT07:00:00\.000Z$/);
    expect(classifyFailure(1, null, 'usage limit reached|1796200000').resetsAt).toBe(new Date(1796200000 * 1000).toISOString());
  });
  it('the very message from the PC (hit at 11:57pm, "resets 12am") frees the account at midnight New York, 3 minutes later, not 20', () => {
    const now = Date.parse('2026-12-02T04:57:43Z');
    const text = "You've hit your 5-hour limit · resets 12am (America/New_York) · out of usage credits";
    expect(classifyFailure(1, null, text).kind).toBe('limit');
    const resetsAt = parseResetText(text, now);
    expect(resetsAt).toBe('2026-12-02T05:00:00.000Z');
    expect(limitEnd(resetsAt, now)).toBe(Date.parse('2026-12-02T05:00:00Z'));
  });
  it('Crew HQ is told about a limit only while the agents are really waiting on it', () => {
    const now = 5_000_000, until = now + 60_000;
    const map = new Map([['ndi-account', until]]), info = new Map([['ndi-account', { at: 'x', resets_at: null, text: 'hit' }]]);
    expect(limitToReport(true, info, map, 'ndi-account', now)).toEqual({ at: 'x', resets_at: null, text: 'hit' });
    expect(limitToReport(false, info, map, 'ndi-account', now)).toBeNull();   // reset, or another account is in use: no banner
    const restarted = limitToReport(true, new Map(), map, 'ndi-account', now);   // the PC restarted: the message is gone, the reset time is not
    expect(restarted.resets_at).toBe(new Date(until).toISOString());
    expect(restarted.text).toContain('limit');
  });
  it('switching to another account and back never leaves a limit behind: each account has its own, and an expired one is not waited on', () => {
    const now = 9_000_000;
    const map = new Map([['a', now + 1000]]);
    expect(waitingOnActive('b', map, now)).toBe(false);   // testing account b while a is out of usage: b runs
    expect(waitingOnActive('a', map, now)).toBe(true);    // back to a before it reset: waits, once
    expect(waitingOnActive('a', map, now + 2000)).toBe(false);   // a has reset: runs
  });
  it('remembers only limits that have not ended yet, so a restart does not forget them or keep old ones', () => {
    const now = 1_000_000;
    expect(limitsToSave(new Map([['ndi-account', now + 5000], ['', now - 1]]), now)).toEqual({ 'ndi-account': now + 5000 });
    expect(limitsToSave(new Map(), now)).toEqual({});
  });
});

describe('a blip never turns a signed-in account into "not signed in"', () => {
  it('tells an answer from no answer', () => {
    expect(isAuthAnswer('{"loggedIn":true}')).toBe(true);
    expect(isAuthAnswer('{"loggedIn":false}')).toBe(true);
    expect(isAuthAnswer('')).toBe(false);
    expect(isAuthAnswer(undefined)).toBe(false);
    expect(isAuthAnswer('Error: network is unreachable')).toBe(false);
  });
  it('keeps the last report when Claude Code gave no answer, and takes a real answer at once', () => {
    const prev = { profile: 'ndi-account', signed_in: true, email: 'ndi@example.org' };
    expect(settleAuth('ndi-account', { signedIn: false, email: '', unknown: true }, prev)).toBe(prev);
    expect(settleAuth('ndi-account', { signedIn: false, email: '' }, prev)).toEqual({ profile: 'ndi-account', signed_in: false, email: '' });
    expect(settleAuth('ndi-account', { signedIn: true, email: 'a@b.c' }, undefined)).toEqual({ profile: 'ndi-account', signed_in: true, email: 'a@b.c' });
    expect(settleAuth('new', { signedIn: false, email: '', unknown: true }, undefined)).toEqual({ profile: 'new', signed_in: false, email: '' });
  });
});

describe('a sign-in folder that an older setup left in another place still counts', () => {
  const only = (...dirs) => (f) => dirs.includes(f.replace(/\\/g, '/'));
  it('finds the account in the first folder that has it', () => {
    const roots = ['C:/Users/K/AppData/Local/KDOpsAgents/accounts', 'C:/Users/K/crew-accounts'];
    expect(accountConfigDir('ndi-account', roots, only('C:/Users/K/crew-accounts/ndi-account'))).toBe('C:/Users/K/crew-accounts/ndi-account');
    expect(accountConfigDir('ndi-account', roots, only('C:/Users/K/AppData/Local/KDOpsAgents/accounts/ndi-account', 'C:/Users/K/crew-accounts/ndi-account'))).toBe('C:/Users/K/AppData/Local/KDOpsAgents/accounts/ndi-account');
    expect(accountConfigDir('ndi-account', roots, only())).toBeNull();
  });
});

describe('answering the owner is quick', () => {
  const chat = { slug: 'cfo', role: 'cfo', source: 'wake', depth: 0, name: 'Hale Stone', reason: 'The owner wrote to you: read your inbox and answer him.' };
  it('knows an owner message from a round, a sweep or a nudge', () => {
    expect(isOwnerChat(chat)).toBe(true);
    expect(isOwnerChat({ ...chat, reason: 'PROACTIVE ROUND. Look over your area.' })).toBe(false);
    expect(isOwnerChat({ ...chat, reason: 'Unread messages are waiting for you: read your inbox and answer.' })).toBe(false);
  });
  it('drops high effort to medium for a chat reply, and keeps it for a brief', () => {
    expect(tierFor({ ...chat, effort: 'high' }).effort).toBe('medium');
    expect(tierFor({ slug: 'cfo', role: 'cfo', reason: 'COMPILE THE DAILY BRIEF.', effort: 'high' }).effort).toBe('high');
    expect(tierFor({ ...chat, effort: 'low' }).effort).toBe('low');
  });
  it('tells the executive to be fast only when the owner is waiting', () => {
    expect(promptFor(chat)).toContain('SPEED: the owner is waiting');
    expect(promptFor({ ...chat, reason: 'PROACTIVE ROUND.' })).not.toContain('SPEED: the owner is waiting');
  });
});

describe('rounds: innovation for everyone, the finance deep dive for the finance team', () => {
  it('asks every executive to find one hidden issue or improvement', () => {
    for (const slug of ['cfo', 'finance_head', 'controller', 'marketing_head', 'ndi_head', 'ops_head', 'people_head', 'engineering_head']) expect(roundReason(slug)).toContain('BE INNOVATIVE AND FIND ISSUES');
  });
  it('gives the deep dive of the KDS finance base to Charles, Edmund and Hale only', () => {
    for (const slug of ['finance_head', 'controller', 'cfo']) expect(roundReason(slug)).toContain('KDS FINANCE DEEP DIVE');
    for (const slug of ['marketing_head', 'ndi_head', 'ops_head', 'people_head', 'engineering_head']) expect(roundReason(slug)).not.toContain('KDS FINANCE DEEP DIVE');
    expect(FINANCE_DEEP_DIVE).toContain('app_schema');
  });
});

describe('the finance round stays affordable', () => {
  it('is long only because of the deep dive, and still short enough to be cheap', () => {
    expect(roundReason('finance_head').length).toBeLessThan(4200);
  });
});

describe('the agents work like people in a good office', () => {
  const t = (slug) => promptFor({ name: 'X', slug, role: 'r', depth: 0, source: 'owner', reason: 'hi' });
  it('every agent knows how to call a meeting, when not to, and that the owner keeps the veto', () => {
    for (const slug of ['cfo', 'finance_head', 'controller', 'engineering_head', 'ndi_head', 'people_head', 'ops_head', 'marketing_head']) {
      const p = t(slug);
      expect(p).toContain('op call_meeting');
      expect(p).toContain('ONE decision a message cannot settle');
      expect(p).toContain('his decision is final (he holds the veto)');
      expect(p).toContain('when you have nothing useful to say, say nothing');
    }
  });
  it('an agent that keeps getting it wrong can be reported, and only the owner decides', () => {
    expect(t('finance_head')).toContain('agent.retire');
    expect(t('finance_head')).toContain('Only the owner decides');
  });
  it('money work must list every line, never guess a rate, and carry itemised evidence', () => {
    const p = t('ndi_head');
    expect(p).toContain('LIST EVERY LINE');
    expect(p).toContain('NEVER guess, round or assume a rate');
    expect(p).toContain('interns, tutors');
    expect(p).toContain('line_items [{name, amount_ngn, basis}], total_ngn, excluded');
  });
  it('each head brings what their role needs, and unknown roles add nothing', () => {
    expect(t('finance_head')).toContain('track income every round');
    expect(t('finance_head')).toContain('DRAFT payroll and payment batches');
    expect(t('engineering_head')).toContain('Triage ideas');
    expect(t('ndi_head')).toContain('interns and tutors included');
    expect(t('cfo')).toContain('Chief of Staff');
    expect(roleInitiative('nobody')).toBe('');
  });
  it('tells every agent how access works: read sources, never raw SQL, never wait on the owner, take initiative', () => {
    for (const slug of ['cfo', 'people_head', 'engineering_head']) {
      const p = t(slug);
      expect(p).toContain('you never ask the owner to allow Supabase or Claude tool permissions'.replace('you never', 'You never run SQL and you never'));
      expect(p).toContain('BEFORE you say you cannot access something, run op sources');
      expect(p).toContain('TAKE INITIATIVE');
    }
  });
  it('tells every agent how to quote a command so an apostrophe never breaks it and no turn is wasted', () => {
    const p = t('finance_head');
    expect(p).toContain('NEVER type an apostrophe');
    expect(p).toContain('Hale\\u0027s');
    expect(p).toContain('send each command ONCE');
    expect(JSON.parse('{"body":"Hale\u0027s note"}').body).toBe("Hale's note");
  });
  it('stays affordable: the whole shared prompt is still short', () => {
    expect(t('finance_head').length).toBeLessThan(22000);
  });
});

describe('online engineer', () => {
  it('starts the workflow on main with the task, the arthur branch and the proposal id, and nothing else', () => {
    const a = onlineDispatchArgs({ id: 'abc-123', payload: { task: 'Fix the budgets update', paths_hint: ['supabase/migrations/x.sql'] } }, 'arthur/fix-budgets-abc123');
    expect(a.slice(0, 3)).toEqual(['workflow', 'run', 'arthur-online.yml']);
    expect(a).toContain('branch=arthur/fix-budgets-abc123');
    expect(a).toContain('proposal_id=abc-123');
    expect(a.find((x) => x.startsWith('task='))).toContain('Fix the budgets update');
    expect(a.find((x) => x.startsWith('task='))).toContain('supabase/migrations/x.sql');
    expect(a.join(' ')).not.toMatch(/--force|main:|delete/);
  });
  it('strips control characters and caps the task at 4000 characters', () => {
    const a = onlineDispatchArgs({ id: 'x', payload: { task: 'ab' + 'c'.repeat(5000) } }, 'arthur/x-x');
    const t = a.find((x) => x.startsWith('task=')).slice(5);
    expect(t.length).toBeLessThanOrEqual(4000);
    expect(t).not.toMatch(/[ -]/);
  });
});

describe('Arthur on Claude web (cloud routine)', () => {
  const task = { id: 'ABCDEF12-3456', payload: { task: 'Fix the login button', paths_hint: ['src/auth', 'src/lib/x.ts'] } };
  it('hands the routine the branch, proposal, task and paths as plain text', () => {
    const t = webFireText(task, 'arthur/fix-abcdef');
    expect(t).toBe('BRANCH: arthur/fix-abcdef\nPROPOSAL: ABCDEF12-3456\nAPPROVED TASK: Fix the login button\nPATHS THAT MAY BE RELEVANT: src/auth, src/lib/x.ts');
    expect(webFireText({ id: 'x', payload: { task: 'a'.repeat(9000) } }, 'arthur/x').length).toBeLessThan(4200);
    expect(webFireText({ id: 'x', payload: { task: 'a\u0000b' } }, 'arthur/x')).toContain('a b');
  });
  it('builds the documented fire request with the per-routine token', () => {
    const r = webFireRequest('trig_01ABC', 'sk-ant-oat01-xyz', task, 'arthur/fix-abcdef');
    expect(r.url).toBe('https://api.anthropic.com/v1/claude_code/routines/trig_01ABC/fire');
    expect(r.init.method).toBe('POST');
    expect(r.init.headers.Authorization).toBe('Bearer sk-ant-oat01-xyz');
    expect(r.init.headers['anthropic-version']).toBeTruthy();
    expect(JSON.parse(r.init.body).text).toContain('BRANCH: arthur/fix-abcdef');
    expect(Object.keys(r.init.headers).join()).not.toMatch(/x-api-key/i);
  });
  it('is ready only with a well-formed routine id and subscription token (never an API key)', () => {
    expect(webRoutineReady('trig_01ABC', 'sk-ant-oat01-abc_DEF-1')).toBe(true);
    expect(webRoutineReady('', 'sk-ant-oat01-abc')).toBe(false);
    expect(webRoutineReady('trig_01ABC', 'sk-ant-api03-abc')).toBe(false);
    expect(webRoutineReady('routine_1', 'sk-ant-oat01-abc')).toBe(false);
  });
});

describe('plan login only (no pay-per-token key)', () => {
  const env = { PATH: '/bin', HOME: '/h', ANTHROPIC_API_KEY: 'sk-ant-api03-x', ANTHROPIC_AUTH_TOKEN: 't', CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_USE_VERTEX: '1', CLAUDE_CODE_OAUTH_TOKEN: 'keep-me' };
  it('removes every billing variable and keeps everything else', () => {
    const out = planEnv(env);
    for (const k of BILLING_ENV) expect(out).not.toHaveProperty(k);
    expect(out).toMatchObject({ PATH: '/bin', HOME: '/h', CLAUDE_CODE_OAUTH_TOKEN: 'keep-me' });
  });
  it('does not change the environment it was given', () => {
    planEnv(env);
    expect(env.ANTHROPIC_API_KEY).toBe('sk-ant-api03-x');
  });
  it('reports which billing variables are set, ignoring empty ones', () => {
    expect(billingEnvFound(env)).toEqual(['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX']);
    expect(billingEnvFound({ ANTHROPIC_API_KEY: '' })).toEqual([]);
    expect(billingEnvFound({})).toEqual([]);
  });
});

describe('house rules in every prompt', () => {
  it('carry the link, test-data, promise, correction and deep-work rules', () => {
    for (const s of ['LINK IT', 'TEST DATA', 'NEVER save a made-up', 'PROMISES', 'OPEN ITEM:', 'CORRECTIONS', 'root fix', 'DEEP:', 'THE BRAIN TOPICS', 'voice', 'stances', 'job-map', 'rolodex']) expect(HOUSE_RULES).toContain(s);
  });
  it('are given to every executive', () => {
    for (const slug of ['cfo', 'finance_head', 'engineering_head', 'people_head']) expect(promptFor({ slug, name: 'X', reason: 'hello', source: 'owner', depth: 0 })).toContain('HOUSE RULES.');
  });
});

describe('DEEP work', () => {
  it('is recognised only at the start of the task text', () => {
    expect(isDeep({ reason: 'DEEP: find why the batch total is off' })).toBe(true);
    expect(isDeep({ reason: '  deep: lower case counts' })).toBe(true);
    expect(isDeep({ reason: 'Please do a deep dive' })).toBe(false);
    expect(isDeep({ reason: 'note: DEEP: later' })).toBe(false);
    expect(isDeep(null)).toBe(false);
  });
  it('raises effort to high on a Sonnet agent and never changes the model unless MODEL_DEEP is set', () => {
    const t = tierFor({ slug: 'finance_head', role: 'finance_head', model: 'claude-sonnet-5-5', effort: 'medium', reason: 'DEEP: why?' });
    expect(t).toEqual({ model: 'claude-sonnet-5-5', effort: 'high' });
  });
  it('leaves a Haiku agent without effort', () => {
    expect(tierFor({ slug: 'controller', role: 'controller', model: 'claude-haiku-5-5', reason: 'DEEP: why?' }).effort).toBe('');
  });
  it('does not touch an ordinary task', () => {
    expect(tierFor({ slug: 'finance_head', role: 'finance_head', model: 'claude-sonnet-5-5', effort: 'medium', reason: 'hello' }).effort).toBe('medium');
  });
});

describe('mail sweep recheck', () => {
  it('closes what the owner already handled and names each message exactly', () => {
    const r = morningReason('yesterday');
    expect(r).toContain('RECHECK');
    expect(r).toContain('Sent folder');
    expect(r).toContain('sender, subject, date');
  });
});

describe('Auto model: the village picks by the kind of work', () => {
  it('a routine sweep runs on the light model with no effort', () => {
    const t = tierFor({ slug: 'ops_head', model: 'auto', role: 'sweep', reason: 'sweep' });
    expect(t.model).toMatch(/haiku/);
    expect(t.effort).toBe('');
  });
  it('anything else on Auto keeps the charter tier (never a surprise upgrade)', () => {
    const t = tierFor({ slug: 'ops_head', model: 'auto', reason: 'Check the vendor list' });
    expect(t.model).toMatch(/^claude-/);
    expect(t.model).not.toMatch(/opus/);
  });
  it('a chat reply stays quick on Auto, even for the CFO', () => {
    expect(tierFor({ slug: 'cfo', model: 'auto', reason: 'The owner wrote to you: how is cash?' }).effort).toBe('medium');
  });
  it('a fixed model is never overridden by the Auto logic', () => {
    expect(tierFor({ slug: 'ops_head', model: 'claude-opus-5-5', role: 'sweep', reason: 'sweep' }).model).toBe('claude-opus-5-5');
  });
});
