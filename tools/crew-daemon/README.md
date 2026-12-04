# Crew daemon

Runs the AI executives on this computer, using your Claude login (no API keys, no cloud routine, no network allowlist).

How it works: every 15 seconds it asks the Crew gateway, with the CFO's key, whether any task is waiting. A task is waiting when you wrote to an
executive, an executive wrote to a colleague, something happened that concerns them (new expenses or invoices, missing receipts, a payment batch),
or it is the daily stand-up or the weekly self-review. For each task it starts one short headless Claude Code session as that executive, with only
that executive's key, which can only run `curl` and read files and only talks to the gateway. Nothing runs when nothing is waiting, and nothing runs
when this PC is off or you are offline (the system only queues event tasks while you are online in KDOps).

## Set up (once)

1. In KDOps open **Crew > Team** and click **Download keys for the PC**. It saves `crew-daemon.env` (one key per executive). Put it in this folder.
   The file is private: never commit it, never send it. (It is already ignored by git.)
2. Make sure `claude` works in a terminal (Claude Code, signed in) and Node 20 or newer is installed.
3. Test: `node crew-daemon.mjs`. Write to an executive in KDOps; within about 15 seconds the log shows `start ...`.
4. Start with Windows: `powershell -ExecutionPolicy Bypass -File install-startup.ps1`.

## Staying on (what keeps the agents running)

- **The start-up task** (`kdops-task.ps1` registers it, the setup file, `install-startup.ps1` and the starter itself all use that one script) starts the agents at sign-in, checks **every 2 minutes** that they are still running (a copy that is running is left alone), and starts them again the moment the PC **wakes from sleep**. If the program is stopped from outside, crashes, or the PC was off, they are back within about 2 minutes of the PC being on.
- **No sleep.** `run-crew-daemon.ps1` asks Windows not to sleep while the agents run (the screen may still turn off; released by Windows when the starter ends), and the setup sets "never sleep while plugged in". Closing the lid or choosing Sleep by hand still pauses them until the PC wakes.
- **One copy only.** The program holds a local port (`LOCK_PORT`, default 47629); a second copy sees it is one of ours and stops with exit code 76 (the starter then stops too). There is no lock file to go stale. Two copies would each run rounds and sweeps from their own saved state and repeat work.
- **The easy restart.** Double-click **Start KD Ops agents** on the desktop (it runs `restart-agents.cmd`): it repairs the task if needed and starts the agents. Safe to press as often as you like. After the stop file was used on a PC, it refuses to start them there (the file `stopped.flag`).
- **Why it stopped.** The starter writes `run-script:` lines to `crew-daemon.log` (every start, and the exit code each time the program ended); the program itself logs a crash, or "stopped from outside (SIGHUP...)" when Windows or another program ends its window.
- A round that was missed while the PC was off is run **once** when it is back (the latest one), not once for every missed hour.
- The Claude sign-in folders stay where they are (`ACCOUNTS_DIR`, and the older `C:/Users/<you>/crew-accounts` is also looked in), so running the setup again never makes a signed-in account look signed out.
- An account that is out of usage is remembered in `limits-state.json` until the reset time Claude gave ("resets 2am (America/New_York)"), also across restarts. With no reset time the agents try again after 10 minutes. Each account has its own limit, so testing another account and switching back never carries a limit over.
- Crew HQ shows the "out of usage" banner only while the agents are really waiting on it: the daemon reports at once when the wait starts or ends, and a limit whose reset time has passed shows as "has reset", not as an alarm.
- A busy PC or a network blip while checking a Claude sign-in keeps the last answer instead of showing "not signed in".

## Settings in `crew-daemon.env` (all optional)

`POLL_SECONDS=5`, `MAX_PARALLEL=5`, `TASK_TIMEOUT_SECONDS=600`, `MODEL_CFO=claude-sonnet-5-5`, `MODEL_TEAM=claude-sonnet-5-5`, `CLAUDE_BIN=claude`, `SWEEP_HOURS=24` (Hale's inbox sweep: once a day, the first check after 7:00; use 3 for every 3 hours).

**Model and effort per agent (the KDOffice charter).** Set on the dashboard: open an agent in KDOps (Crew), use the Model box (model and thinking effort) and press Save. The daemon is handed exactly that with each task, so what the screen shows is what runs. The charter's tiers are seeded: Hale and Arthur Sonnet with high effort, Charles, Charlotte, Amelia and Henry Sonnet with standard (medium) effort, Edmund and Margaret Haiku with no effort set. The settings in `crew-daemon.env` (`MODEL_CFO`, `MODEL_TEAM`, `MODEL_LIGHT`, `EFFORT_CFO`, `EFFORT_ARTHUR`, `EFFORT_TEAM`) are now only the fallback when a task does not carry them (an older database). A routine inbox sweep runs at the team effort even for Hale. After pulling this change, restart the daemon.

## It updates itself

Every 10 minutes the daemon fetches `origin/main`. When main has new commits it fast-forwards this repo (never a forced or merging change) and restarts itself as soon as no task is running,
so a new model setting, a fix or a new feature reaches this PC without you doing anything. `AUTO_UPDATE=0` turns it off, `AUTO_UPDATE_MINUTES` changes the 10. It needs `git` signed in to GitHub, and
the daemon folder inside a checkout of kd-ops-hub on the `main` branch. **One last manual step:** double-click `update-crew-daemon.cmd` in this folder (it pulls `main` and runs `install-startup.ps1`) (it now starts `run-crew-daemon.ps1`, which starts the
daemon again whenever it stops). After that, never again. The log says `updated to <commit>: restarting` when it happens.

## Claude accounts (switch the account the agents use)

In KDOps open **Crew HQ > Usage > Claude accounts**. Add an account (a name, and the email you sign in with), press **Sign in**: within about 30 seconds this PC opens
Claude's own login page for that account (it runs `claude auth login` with the account's own folder, `C:/Users/KING/crew-accounts/<key>`). Log in there with your email.
The daemon then reports **Signed in** (it asks Claude Code with `claude auth status`), and only then can you press **Use this**: every agent runs on that account from the
next task (or choose an account for one agent in its profile). **The PC's normal login** is the default, and your own Claude Code login is never touched. Nothing secret
is stored in KDOps: an account is a name, an email, a folder key and a yes/no. The PC has to be on with the daemon running (restart it after updating). `ACCOUNTS_DIR`
changes the folder. Manual alternative: `node crew-daemon.mjs --login <key>`.

## Arthur reads SubSync too (read-only)

Besides `kd-ops-hub`, Arthur gets a read-only copy of SubSync (Read, Glob and Grep only). It is cloned straight from GitHub (`https://github.com/King-Iyene/subsync.git`, shallow) into `C:/Users/KING/crew-work/subsync-readonly` the first time he runs, and refreshed before each of his runs, so you do not need a local clone. This needs the PC's git to be signed in to GitHub (it is private). Settings (all optional): `SUBSYNC_REPO_URL`, `SUBSYNC_READONLY_DIR`. Changes to SubSync are proposals you approve; coding tasks that write a pull request are still `kd-ops-hub` only.

## Engineer tasks (Arthur writes code, you merge)

Give Arthur (Head of Engineering) a coding task in KDOps. He reads the repo read-only, writes a plan and files ONE proposal (`external.github`, payload
`{task, repo, paths_hint?}`, risk at least medium). Nothing happens until you **approve** it in the Crew decisions. Then this daemon starts a one-off
"engineer" Claude Code session (at most one at a time, 25 minute limit, one retry) that:

1. works in a fresh git worktree `C:/Users/KING/crew-work/<proposalId>` cut from `origin/main` (removed afterwards; kept when the task failed, for inspection);
2. reads `CLAUDE.md` and the code, makes the smallest correct change, adds or adjusts tests, runs eslint and vitest on what it touched;
3. commits, pushes branch `arthur/<slug>`, opens a pull request ("Generated with Claude Code") and reports the PR link back to Arthur (`report_done`).

Arthur may merge his own PR once every check is green (the gate checks this itself); a database migration only with its rollback file in the same PR (owner decision 2026-12-03), and anything touching payment code, workflows or the crew daemon is left for you to merge; and every pull request in KDPay and kd-recon, is left for you to merge. Hard guards (`crew-guard.mjs`, run by Claude Code before every tool call of that session):
no push to `main`/`master` or to any branch not starting with `arthur/`, no force push, no `gh pr close`, no merge unless the checks are green and the files are not sensitive, no reading `.env` or key files, nothing outside
its worktree, no web or other connectors. Works in any repository under King-Iyene. Only `git` (including read-only branch listing and deleting his own merged arthur/ branches), `gh pr create/view/checks/list/merge`, `gh run list/view`, `npm`/`npx` test and lint, and `Read/Edit/Write/Glob/Grep` inside the worktree.

Needs: the `gh` command signed in, and the repo clone at `ENGINEER_REPO_DIR` with `npm install` done (the worktree reuses its `node_modules`).
Optional settings in `crew-daemon.env`: `ENGINEER_REPO_DIR=G:/GitHub Repos/kd-ops-hub`, `ENGINEER_WORK_DIR=C:/Users/KING/crew-work`, `ENGINEER_TIMEOUT_SECONDS=1500`, `MODEL_ENGINEER`, `EFFORT_ENGINEER=high`.
**Arthur on Claude web (optional, on your subscription, no API key).** A cloud routine named "Arthur web engineer" (claude.ai/code/routines, id trig_014SRDZqXXsfLT3kMpZPmmkS) builds an approved task in a cloud session, on a branch Arthur names (arthur/...), and opens the pull request. It never merges. To switch it on: open the routine, Add trigger > API, click Generate token (shown once; it can only fire this one routine), then add to crew-daemon.env: ARTHUR_ROUTINE_ID=trig_014SRDZqXXsfLT3kMpZPmmkS and ARTHUR_ROUTINE_TOKEN=<the token>, and restart the daemon. ARTHUR_MODE=local (default) builds on this PC and uses the web only when this PC has no local copy of the code or the proposal says where=web; ARTHUR_MODE=web uses the web first and falls back to this PC if the web start fails. The fire has no idempotency key, so the daemon never retries it. Limits: 30 fires an hour per routine.

Tests: `npx vitest run tools/crew-daemon`.
