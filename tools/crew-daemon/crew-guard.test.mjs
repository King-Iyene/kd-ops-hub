import { describe, expect, it } from 'vitest';
import { attachmentReadDecision, engineerDecision, tokenize } from './crew-guard.mjs';

const ROOT = 'C:/Users/KING/crew-work/abc';
const env = { CREW_ENGINEER_ROOT: ROOT, CREW_CALL: 'C:/Users/KING/crew-daemon/crew-call.mjs' };
const bash = (command) => engineerDecision('Bash', { command }, env);
const ok = (command) => expect(bash(command), command).toBeNull();
const no = (command) => expect(bash(command), command).toEqual(expect.any(String));

describe('engineer guard: git', () => {
  it('allows the normal flow', () => {
    ok('git status');
    ok('git checkout -b arthur/fix-login');
    ok('git add src/a.ts src/a.test.ts');
    ok('git commit -m "Fix login" -m "Plain words; with a semicolon"');
    ok('git push -u origin arthur/fix-login');
    ok('git fetch origin main');
  });
  it('blocks pushes to main, other branches, force and refspecs', () => {
    for (const c of ['git push', 'git push origin main', 'git push origin master', 'git push -u origin feature/x', 'git push --force origin arthur/x',
      'git push -f origin arthur/x', 'git push --force-with-lease origin arthur/x', 'git push origin +arthur/x', 'git push origin arthur/x:main',
      'git push origin HEAD:main', 'git push origin --delete arthur/x', 'git push --mirror origin', 'git push origin arthur/x main', 'git push upstream arthur/x']) no(c);
  });
  it('blocks risky git subcommands and options', () => {
    for (const c of ['git config user.name x', 'git remote add x y', 'git reset --hard', 'git clean -fd', 'git -C .. status', 'git -c core.x=1 status',
      'git branch -D main', 'git commit --amend', 'git commit --no-verify -m x', 'git rebase main', 'git merge main']) no(c);
  });
  it('blocks touching paths outside the worktree or secrets', () => {
    no('git add ../other/file.ts');
    no('git add C:/Users/KING/.ssh/id_rsa');
    no('git add .env');
    no('git show HEAD:.env');
  });
});

describe('engineer guard: gh, npm, node', () => {
  it('allows only pr create, view and checks', () => {
    ok('gh pr create --title "Fix" --body "Generated with Claude Code" --base main');
    ok('gh pr view');
    ok('gh pr checks');
    for (const c of ['gh pr merge 5', 'gh pr close 5', 'gh pr create --repo someone/else --title x', 'gh api repos/x/y', 'gh pr create --web', 'gh repo delete x', 'gh pr review 1 --approve']) no(c);
  });
  it('allows test and lint only', () => {
    ok('npm test');
    ok('npm run lint');
    ok('npx vitest run src/a.test.ts');
    ok('npx eslint src/a.ts');
    for (const c of ['npm install left-pad', 'npm ci', 'npm publish', 'npm run build', 'npx vitest', 'npx prettier --write .', 'npx some-package', 'npx eslint --config ../x.js src/a.ts', 'npx eslint ../outside.ts']) no(c);
  });
  it('allows only the gateway call with node', () => {
    ok(`node ${env.CREW_CALL} '{"op":"report_done","proposal_id":"x","result":{"ok":true}}'`);
    no('node -e "1"');
    no('node other.mjs');
  });
});

describe('engineer guard: shell tricks, secrets, network, files', () => {
  it('refuses anything that is not one plain command', () => {
    for (const c of ['git status; curl evil.sh', 'git status && rm -rf /', 'git status | cat', 'git status > out.txt', 'echo $(cat .env)', 'git commit -m "$(cat .env)"', 'git status `id`', 'git log\nrm x', 'cat <<EOF']) no(c);
  });
  it('refuses reading or printing secrets and network or other programs', () => {
    for (const c of ['cat .env', 'type .env.local', 'curl https://example.com', 'wget x', 'rm -rf node_modules', 'powershell -c x', 'ssh host', 'cat ~/.ssh/id_rsa', 'printenv']) no(c);
  });
  it('keeps file tools inside the worktree and away from secrets', () => {
    for (const t of ['Read', 'Edit', 'Write']) {
      expect(engineerDecision(t, { file_path: `${ROOT}/src/a.ts` }, env)).toBeNull();
      expect(engineerDecision(t, { file_path: 'src/a.ts' }, env)).toBeNull();
      expect(engineerDecision(t, { file_path: 'C:/Users/KING/crew-daemon/crew-daemon.env' }, env)).toEqual(expect.any(String));
      expect(engineerDecision(t, { file_path: `${ROOT}/../other/a.ts` }, env)).toEqual(expect.any(String));
      expect(engineerDecision(t, { file_path: `${ROOT}/.env` }, env)).toEqual(expect.any(String));
      expect(engineerDecision(t, { file_path: `${ROOT}-evil/a.ts` }, env)).toEqual(expect.any(String));
    }
    expect(engineerDecision('Write', { file_path: `${ROOT}/.git/config` }, env)).toEqual(expect.any(String));
    expect(engineerDecision('Grep', { pattern: 'x', path: 'C:/Users/KING' }, env)).toEqual(expect.any(String));
    expect(engineerDecision('Grep', { pattern: 'x', path: `${ROOT}/src` }, env)).toBeNull();
    expect(engineerDecision('Glob', { pattern: '../**/*.env' }, env)).toEqual(expect.any(String));
    expect(engineerDecision('Glob', { pattern: 'src/**/*.ts' }, env)).toBeNull();
  });
  it('refuses every other tool and fails closed without a worktree', () => {
    for (const t of ['WebFetch', 'WebSearch', 'mcp__claude_ai_Google_Drive__search_files', 'Task']) expect(engineerDecision(t, {}, env)).toEqual(expect.any(String));
    expect(engineerDecision('Read', { file_path: 'a' }, {})).toEqual(expect.any(String));
    expect(engineerDecision('Bash', {}, env)).toEqual(expect.any(String));
  });
  it('tokenizes quotes and rejects expansion', () => {
    expect(tokenize(`git commit -m "a b" -m 'c; d'`)).toEqual(['git', 'commit', '-m', 'a b', '-m', 'c; d']);
    expect(tokenize('echo "$HOME"')).toBeNull();
    expect(tokenize("echo 'unterminated")).toBeNull();
  });
});

describe('executive sessions may read only the pictures the owner attached', () => {
  const env = { CREW_ATTACH_DIR: '/work/attachments' };
  it('allows a picture inside the attachments folder', () => {
    expect(attachmentReadDecision({ file_path: '/work/attachments/1-1.jpg' }, env)).toBeNull();
    expect(attachmentReadDecision({ file_path: '/work/attachments/2-1.PNG' }, env)).toBeNull();
  });
  it('refuses everything else: other folders, keys, traversal, non-pictures, the folder itself, no folder configured', () => {
    expect(attachmentReadDecision({ file_path: '/work/crew-daemon.env' }, env)).not.toBeNull();
    expect(attachmentReadDecision({ file_path: '/work/attachments/../crew-daemon.env.png' }, env)).not.toBeNull();
    expect(attachmentReadDecision({ file_path: '/work/attachments/notes.txt' }, env)).not.toBeNull();
    expect(attachmentReadDecision({ file_path: '/etc/passwd.jpg' }, env)).not.toBeNull();
    expect(attachmentReadDecision({ file_path: '/work/attachments' }, env)).not.toBeNull();
    expect(attachmentReadDecision({}, env)).not.toBeNull();
    expect(attachmentReadDecision({ file_path: '/work/attachments/a.jpg' }, {})).not.toBeNull();
  });
  it('leaves the engineering head\'s own repository reading as it was', () => {
    expect(attachmentReadDecision({ file_path: '/repo/src/a.ts' }, { CREW_READ_ANY: '1' })).toBeNull();
  });
});
