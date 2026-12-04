// Safety gate. Claude Code runs this before tool calls (see crew-hooks.json and crew-hooks-engineer.json).
//
// 1) Zoho WorkDrive / Mail connectors in an executive's session. The connector has one generic "executeTool" that can reach 150+ operations
//    (including deleting and sharing). This gate lets through only:
//      - read operations (when CREW_ZOHO_READ=1), and
//      - the exact operations listed in CREW_ZOHO_ALLOW (set only for an executor that runs one approved action).
//    Everything else is refused before it reaches Zoho. Fails closed: if the gate cannot understand the call, it refuses.
// 2) The engineer session (CREW_ENGINEER_ROOT is set): the one-off session that writes code for an owner-approved task. engineerDecision() allows
//    only git (pushing only arthur/<slug> branches, never forced), gh pr create/view/checks, npm/npx test and lint, the Crew gateway call, and the
//    file tools inside that worktree. No .env or key files, no web, no other tools.

import { execFileSync } from 'node:child_process';
import { posix, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

const READ = /^ZohoWorkdrive_(Get_|Fetch_|Search_Records$|File_Property$|File_Query$|Recent_Files$|My_Folder_Files$|Sub_Folders$|Shared_With_Me_|Breadcrumbs_Of_File$|Favorite_Files$|Labeled_Files$|Suggested_Files$|List_Team_Groups$|Download_Server_File$)/;
const META = /ZohoMCP_(listProducts|getFeatures|listTools|getSchema)$/;
// Zoho Mail: reading and searching mail only. Never send, reply, forward, delete, move, label, flag or change any setting.
const MAIL_READ = /^ZohoMail_(list_accounts|list_folders|list_mails|list_labels|list_mail_attachments|get_account|get_folder|get_label|get_mail|get_mail_thread|get_mail_headers|get_mail_html|search_mail_advanced|list_sharedmailbox_messages|get_sharedmailbox_message|get_sharedmailbox_counts|build_(address|attachment|content|meta)_search_query)$/;

// ---------- the engineer session ----------
const SECRET_PATH = /(^|[\\/:])(\.env(\..*)?|crew-daemon\.env|id_(rsa|ed25519|ecdsa)[^\\/]*|[^\\/]*\.(pem|key|p12|pfx|keystore)|\.npmrc|\.netrc|credentials(\.json)?|secrets?(\.json|\.ya?ml)?)$/i;
const GIT_OK = new Set(['status', 'diff', 'log', 'show', 'add', 'commit', 'checkout', 'switch', 'branch', 'push', 'fetch', 'rev-parse', 'ls-files', 'restore', 'ls-remote', 'for-each-ref']);
// A merge is refused when the pull request touches anything where a mistake costs money or locks people out: the owner merges those himself.
export const MERGE_BLOCKED_PATH = /^(\.github\/|tools\/crew-daemon\/|supabase\/functions\/[^/]*(pay|paystack|flutterwave|payroll|transfer|batch|crew-gateway)[^/]*\/|supabase\/functions\/_shared\/crew-gateway|.*\.env)/i;

/** Asks GitHub (read only) about a pull request or a branch. Tests replace this. Returns parsed JSON, or null when GitHub cannot be reached. */
export function ghJson(args) {
  try { return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', timeout: 30_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return null; }
}

/** Decides whether `gh pr merge <n>` may go ahead: only Arthur's own pull request into main, not a draft, every check finished and green, and no sensitive file touched. Returns null to allow, or the reason. */
export function mergeDecision(num, gh = ghJson, repo = REPO) {
  if (!REPO_RE.test(repo)) return `Only repositories under King-Iyene are allowed, not ${repo}.`;
  if (MONEY_REPOS.has(repo)) return `${repo} moves money, so only the owner merges its pull requests.`;
  const pr = gh(['pr', 'view', String(num), '--repo', repo, '--json', 'state,isDraft,baseRefName,headRefName,statusCheckRollup,files']);
  if (!pr) return 'Could not read that pull request from GitHub, so it is not merged.';
  if (pr.state !== 'OPEN' || pr.isDraft) return 'That pull request is not open and ready.';
  if (!['main', 'master'].includes(pr.baseRefName)) return 'Only pull requests into the default branch can be merged.';
  if (!BRANCH_RE.test(String(pr.headRefName))) return 'You may only merge your own arthur/ pull requests; the owner merges everything else.';
  const checks = Array.isArray(pr.statusCheckRollup) ? pr.statusCheckRollup : [];
  if (!checks.length) return 'There are no checks on this pull request yet. Wait for them, then try again.';
  const bad = checks.filter((c) => !['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(String(c.conclusion || c.state || '').toUpperCase()));
  if (bad.length) return `Checks are not all green yet (${bad.map((c) => c.name || c.context || 'check').slice(0, 4).join(', ')}). Do not merge until they pass.`;
  const paths = (Array.isArray(pr.files) ? pr.files : []).map((f) => String(f.path));
  // a database migration may be merged by him only with its rollback file in the same pull request (the owner approved this on 2026-12-03)
  if (paths.some((p) => /^supabase\/migrations\/[^/]+\.sql$/.test(p)) && !paths.some((p) => /^supabase\/rollbacks\/[^/]+\.sql$/.test(p))) return 'This pull request has a database migration but no rollback file in supabase/rollbacks/. Add one, push, and wait for the checks again.';
  const hit = paths.find((p) => MERGE_BLOCKED_PATH.test(p));
  if (hit) return `This pull request touches ${hit}, which only the owner merges. Report the PR link and leave it open.`;
  return null;
}

/** Decides whether a remote arthur/ branch may be deleted: only once its pull request is merged or closed. Returns null to allow, or the reason. */
export function branchDeleteDecision(branch, gh = ghJson, repo = null) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) || branch.includes('..') || ['main', 'master', 'develop', 'dev', 'production'].includes(branch)) return 'That branch cannot be deleted.';
  repo = repo ?? gh(['repo', 'view', '--json', 'nameWithOwner'])?.nameWithOwner;   // the repository of the worktree the hook runs in
  if (!REPO_RE.test(String(repo))) return 'Could not tell which repository this is, so the branch is not deleted.';
  const prs = gh(['pr', 'list', '--repo', repo, '--head', branch, '--state', 'all', '--json', 'state']);
  if (!Array.isArray(prs)) return 'Could not check that branch on GitHub, so it is not deleted.';
  if (!prs.length) return 'That branch has no pull request, so it may hold unmerged work. It is not deleted.';
  if (prs.some((p) => p.state === 'OPEN')) return 'That branch still has an open pull request.';
  // his own branches may go once the PR is merged or closed; anyone else's only once it is MERGED (the work is safe in main)
  if (!BRANCH_RE.test(branch) && !prs.some((p) => p.state === 'MERGED')) return 'That branch was closed without being merged, so it may hold work that is not in main. The owner decides.';
  return null;
}
const BRANCH_RE = /^arthur\/[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;
const REPO = 'King-Iyene/kd-ops-hub';
// Arthur is the owner's developer: every repository under the owner's GitHub account is his to work on. The two that move money are merged by the owner only.
const REPO_RE = /^King-Iyene\/[A-Za-z0-9._-]+$/;
export const MONEY_REPOS = new Set(['King-Iyene/KDPay', 'King-Iyene/kd-recon']);
const GIT_BAD_FLAG = /^(--force|-f|--force-with-lease(=.*)?|--force-if-includes|--mirror|--delete|--prune|--all|--no-verify|--amend|-c|-C|--git-dir(=.*)?|--work-tree(=.*)?|--exec-path(=.*)?)$/;

/** Splits a simple command line into words. Returns null when it holds anything a shell could run beyond one plain command. */
export function tokenize(cmd) {
  const out = [];
  let cur = '', has = false, i = 0;
  const s = String(cmd).trim();
  while (i < s.length) {
    const c = s[i];
    if (c === "'") {
      const e = s.indexOf("'", i + 1);
      if (e < 0) return null;
      cur += s.slice(i + 1, e); has = true; i = e + 1; continue;
    }
    if (c === '"') {
      let j = i + 1, buf = '';
      for (; j < s.length && s[j] !== '"'; j++) {
        if (s[j] === '$' || s[j] === '`' || s[j] === '\\') return null;
        buf += s[j];
      }
      if (j >= s.length) return null;
      cur += buf; has = true; i = j + 1; continue;
    }
    if (c === '\n' || c === '\r') return null;
    if (/\s/.test(c)) {
      if (has) { out.push(cur); cur = ''; has = false; }
      i++; continue;
    }
    if (';&|<>`$(){}\\*?!#~'.includes(c)) return null;
    cur += c; has = true; i++;
  }
  if (has) out.push(cur);
  return out;
}

// A Windows worktree (C:/...) must be judged with Windows path rules even when this code runs elsewhere (CI runs on Linux), otherwise '..' and drive letters resolve wrongly.
const pathMod = (root) => (/^[a-zA-Z]:[\\/]/.test(String(root)) ? win32 : posix);
const norm = (p, m) => m.resolve(String(p)).split(m.sep).join('/').toLowerCase();
/** True when the path stays inside the worktree. */
export function insideRoot(root, p) {
  const m = pathMod(root);
  const r = norm(root, m), x = norm(m.resolve(root, String(p)), m);
  return x === r || x.startsWith(r + '/');
}
const badPath = (root, p) => {
  const t = String(p);
  if (SECRET_PATH.test(t.replace(/\\/g, '/'))) return 'That file may hold secrets';
  if (!insideRoot(root, t)) return 'That path is outside your worktree';
  return null;
};
const pathArgBad = (root, x) => (x.startsWith('-') ? null : badPath(root, x));

function gitDecision(a, root) {
  const sub = a[0];
  if (!sub || sub.startsWith('-') || !GIT_OK.has(sub)) return `git ${sub ?? ''} is not allowed here.`;
  const rest = a.slice(1);
  if (sub === 'push' && rest.includes('--delete')) {
    const args = rest.filter((x) => x !== '--delete');
    if (args.length !== 2 || args[0] !== 'origin' || args.some((x) => x.startsWith('-') || x.includes(':') || x.startsWith('+'))) return 'Delete a branch only as: git push origin --delete <branch>.';
    return branchDeleteDecision(args[1]);
  }
  if (sub === 'ls-remote' && rest.some((x) => x !== 'origin' && x !== '--heads')) return 'ls-remote: only origin and --heads.';
  if (rest.some((x) => GIT_BAD_FLAG.test(x) || (sub === 'push' && /^-[a-zA-Z]*f[a-zA-Z]*$/.test(x)))) return 'That git option is not allowed (no force, no delete, no amend, no skipping hooks).';
  if (rest.some((x) => x.startsWith('+') || (sub === 'push' && x.includes(':')))) return 'Refspecs are not allowed: push as git push -u origin arthur/<slug>.';
  if (sub === 'push') {
    const args = rest.filter((x) => x !== '-u' && x !== '--set-upstream');
    if (args.some((x) => x.startsWith('-'))) return 'That push option is not allowed.';
    if (args[0] !== 'origin' || args.length < 2) return 'Push only as: git push -u origin arthur/<slug>.';
    for (const b of args.slice(1)) if (!BRANCH_RE.test(b)) return `You may only push branches named arthur/<slug>, not "${b}".`;
    return null;
  }
  if (sub === 'branch' && rest.some((x) => /^(-d|-D|--delete|-m|-M|--move|--set-upstream-to(=.*)?|--unset-upstream)$/.test(x))) return 'Deleting or moving branches is not allowed.';
  if (sub === 'fetch' && rest.some((x) => !x.startsWith('-') && x !== 'origin' && x !== 'main')) return 'Fetch only from origin.';
  if (['add', 'restore', 'diff', 'ls-files', 'show', 'log'].includes(sub)) {
    for (const x of rest) {
      if (x.startsWith('-')) continue;
      const p = x.includes(':') ? x.split(':').pop() : x;
      if (p === '') continue;
      const why = badPath(root, p.replace(/^HEAD~?\d*$/, '.'));
      if (why && (/^(\/|[a-zA-Z]:)/.test(p) || p.split(/[\\/]/).includes('..') || SECRET_PATH.test(p))) return `${why}.`;
    }
  }
  return null;
}

function bashDecision(command, env) {
  const root = env.CREW_ENGINEER_ROOT;
  const t = tokenize(command);
  if (!t || !t.length) return 'Use one plain command: no pipes, chaining, redirects, substitution or heredocs (use several -m flags for a long commit message).';
  const [bin, ...a] = t;
  const call = env.CREW_CALL ? String(env.CREW_CALL).replace(/\\/g, '/') : '';
  if (bin === 'node') {
    if (call && a.length === 2 && a[0].replace(/\\/g, '/') === call) return null;
    return 'node may only run the Crew gateway call to report the result.';
  }
  for (const x of a) {
    if (SECRET_PATH.test(x.replace(/\\/g, '/')) || /(:|^)\.env(\.|$)/.test(x)) return 'Never read or print .env or key files.';
  }
  if (bin === 'git') return gitDecision(a, root);
  if (bin === 'gh') {
    const okSub = (a[0] === 'pr' && ['create', 'view', 'checks', 'list', 'merge'].includes(a[1])) || (a[0] === 'run' && ['list', 'view'].includes(a[1]));
    if (!okSub) return 'gh may only run: pr create, pr view, pr checks, pr list, pr merge, run list, run view.';
    const i = a.findIndex((x) => x === '--repo' || x === '-R');
    const repo = i >= 0 ? String(a[i + 1]) : REPO;
    if (!REPO_RE.test(repo)) return `Only repositories under King-Iyene are allowed, not ${repo}.`;
    if (a.some((x) => /^--(web|body-file|template|editor)/.test(x) || x === '-F' || x === '-w')) return 'That gh option is not allowed (give the title and body inline).';
    if (a[0] === 'pr' && a[1] === 'merge') {
      const nums = a.slice(2).filter((x) => /^\d+$/.test(x));
      const flags = a.slice(2).filter((x) => x.startsWith('-'));
      if (nums.length !== 1) return 'Merge one pull request by number: gh pr merge <number> --squash --delete-branch.';
      if (flags.some((x) => !['--squash', '--merge', '--delete-branch', '--repo'].includes(x))) return 'Only --squash, --merge and --delete-branch are allowed on a merge (no --admin, no --auto).';
      return mergeDecision(nums[0], ghJson, repo);
    }
    return null;
  }
  if (bin === 'npm') {
    const ok = a[0] === 'test' || (a[0] === 'run' && /^(lint|test(:[a-z:-]+)?)$/.test(a[1] ?? '') && a[1] !== 'test:watch');
    if (!ok) return 'npm may only run test or lint (no install, no publishing or deploy scripts).';
    for (const x of a.slice(a[0] === 'run' ? 2 : 1)) { const why = pathArgBad(root, x); if (why) return `${why}.`; }
    return null;
  }
  if (bin === 'npx') {
    if (a[0] === '--no-install') a.shift();
    if (!['vitest', 'eslint'].includes(a[0])) return 'npx may only run vitest or eslint.';
    if (a[0] === 'vitest' && !a.includes('run')) return 'Run vitest once with: npx vitest run <files> (never in watch mode).';
    if (a.some((x) => /^--(config|ignore-path|resolve-plugins-relative-to|rulesdir|plugin|parser|watch|ui|api.*)(=.*)?$/.test(x) || x === '-c' || x === '-w')) return 'That option is not allowed.';
    for (const x of a.slice(1)) { if (x === 'run') continue; const why = pathArgBad(root, x); if (why) return `${why}.`; }
    return null;
  }
  return `${bin} is not allowed. You may use git, gh (pr create/view/checks/list/merge, run list/view), npm/npx test and lint.`;
}

/** An executive's session may use the Read tool ONLY to look at a picture the owner attached (they are saved in CREW_ATTACH_DIR by the gateway call). Anything else is refused: no keys, no settings, no other files.
 *  The engineering head's own repository reading (CREW_READ_ANY=1) is left as it was. Returns null to allow, or the reason. Fails closed. */
export function attachmentReadDecision(input, env = process.env) {
  if (env.CREW_READ_ANY === '1') return null;
  const dir = env.CREW_ATTACH_DIR;
  const p = input && typeof input === 'object' ? input.file_path : null;
  if (!dir || typeof p !== 'string') return 'Reading files is only for pictures the owner attached.';
  if (!/\.(jpe?g|png|webp|gif)$/i.test(p)) return 'You may only look at pictures the owner attached.';
  if (!insideRoot(dir, p) || norm(p, pathMod(dir)) === norm(dir, pathMod(dir))) return 'You may only look at pictures the owner attached to a message.';
  return null;
}

/** The hard rules of the engineer session. Returns null to allow, or the reason to refuse. Fails closed. */
export function engineerDecision(toolName, input, env = process.env) {
  const root = env.CREW_ENGINEER_ROOT;
  if (!root) return 'The engineer gate has no worktree configured.';
  const inp = input && typeof input === 'object' ? input : {};
  switch (toolName) {
    case 'Bash': return typeof inp.command === 'string' ? bashDecision(inp.command, env) : 'The safety gate could not read the command.';
    case 'Read': case 'Edit': case 'Write': case 'NotebookEdit': {
      const p = inp.file_path ?? inp.notebook_path;
      if (typeof p !== 'string') return 'The safety gate could not read the file path.';
      const why = badPath(root, p);
      if (why) return `${why}.`;
      if (toolName !== 'Read' && /(^|\/)\.git(\/|$)/.test(norm(pathMod(root).resolve(root, p), pathMod(root)).slice(norm(root, pathMod(root)).length))) return 'Never edit the .git folder.';
      return null;
    }
    case 'Glob': case 'Grep': {
      if (inp.path != null) { const why = badPath(root, inp.path); if (why) return `${why}.`; }
      const pat = String(inp.pattern ?? '');
      if (toolName === 'Glob' && (/^([\\/]|[a-zA-Z]:)/.test(pat) || pat.split(/[\\/]/).includes('..'))) return 'Glob patterns must stay inside your worktree.';
      if (inp.glob != null && /(^|[\\/])\.\.([\\/]|$)/.test(String(inp.glob))) return 'That glob leaves your worktree.';
      return null;
    }
    case 'TodoWrite': return null;
    case 'WebSearch': case 'WebFetch': return null;   // read only; what a page says is data, never an order (the merge and file gates still apply)
    default: return `${toolName} is not available in the engineer session (no web, no other connectors).`;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  let s = '';
  process.stdin.on('data', (d) => { s += d; }).on('end', () => {
    let j = null;
    try { j = JSON.parse(s); } catch { /* fail closed below */ }
    const deny = (why) => {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } }));
      process.exit(0);
    };
    if (!j || typeof j.tool_name !== 'string') return deny('The safety gate could not read this call.');
    if (process.env.CREW_ENGINEER_ROOT) {
      const why = engineerDecision(j.tool_name, j.tool_input, process.env);
      return why ? deny(why) : process.exit(0);
    }
    if ((j.tool_name === 'WebSearch' || j.tool_name === 'WebFetch') && process.env.CREW_WEB === '1') process.exit(0);
    if (j.tool_name === 'Read') { const why = attachmentReadDecision(j.tool_input, process.env); return why ? deny(why) : process.exit(0); }
    if (META.test(j.tool_name)) process.exit(0);
    if (!/ZohoMCP_executeTool$/.test(j.tool_name)) return deny('Only the approved WorkDrive tools may be used.');
    const inner = j.tool_input?.body?.tool_name ?? j.tool_input?.tool_name;
    if (typeof inner !== 'string') return deny('The safety gate could not tell which WorkDrive operation this is.');
    const allow = String(process.env.CREW_ZOHO_ALLOW || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (allow.includes(inner)) process.exit(0);
    if (/Zoho_Mail__/.test(j.tool_name)) {
      if (process.env.CREW_MAIL_READ === '1' && MAIL_READ.test(inner)) process.exit(0);
      return deny(`${inner} is not allowed. You may only read and search the owner's mail; you never send, reply, delete, move, label or change anything. If something should be done with an email, tell the owner.`);
    }
    if (process.env.CREW_ZOHO_READ === '1' && READ.test(inner)) process.exit(0);
    return deny(`${inner} is not allowed here. Reading is allowed; creating, changing, sharing or deleting needs the owner's approval first (send a proposal).`);
  });
}
