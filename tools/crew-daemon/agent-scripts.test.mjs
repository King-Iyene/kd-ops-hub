// The agents' PowerShell scripts run on a Windows PC the owner cannot debug, and a typo in one is only found when the agents stay off. So Windows PowerShell's OWN parser reads every
// script here (and the setup file the website makes), and the shared task script is loaded and its pieces run for real. Skipped on a computer that is not Windows.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { buildInstaller, buildRemover } from '../../src/features/crew/agentInstaller';

vi.setConfig({ testTimeout: 60_000 });   // starting Windows PowerShell can take several seconds on a busy PC
const win = process.platform === 'win32';
const here = (n) => join(dirname(fileURLToPath(import.meta.url)), n);
const psPart = (cmdText) => cmdText.slice(cmdText.lastIndexOf('#PS-START') + '#PS-START'.length);
const parseErrors = (file) => {
  const script = `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file.replace(/'/g, "''")}',[ref]$t,[ref]$e);($e|ForEach-Object{ "line $($_.Extent.StartLineNumber): $($_.Message)" }) -join "\`n"`;
  return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' }).trim();
};
const ps = (script) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8' }).trim();

describe.skipIf(!win)('the PowerShell scripts are valid Windows PowerShell', () => {
  for (const f of ['kdops-task.ps1', 'run-crew-daemon.ps1', 'install-startup.ps1']) {
    it(`${f} has no syntax errors`, () => { expect(parseErrors(here(f))).toBe(''); });
  }
  it('the setup file the website makes has none (with real-looking keys in it)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kd-setup-'));
    try {
      const file = join(dir, 'setup.ps1');
      writeFileSync(file, psPart(buildInstaller({ origin: 'https://ops.example.com', keys: { cfo: 'crew_' + 'a'.repeat(48), finance_head: 'crew_' + 'b'.repeat(48) } })));
      expect(parseErrors(file)).toBe('');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('the stop file has none', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kd-stop-'));
    try {
      const file = join(dir, 'stop.ps1');
      writeFileSync(file, psPart(buildRemover()));
      expect(parseErrors(file)).toBe('');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  it('are plain ASCII (Windows PowerShell 5.1 would read anything else as ANSI and garble it)', () => {
    for (const f of ['kdops-task.ps1', 'run-crew-daemon.ps1', 'install-startup.ps1', 'restart-agents.cmd']) expect(readFileSync(here(f), 'utf8')).toMatch(/^[\x09\x0a\x0d\x20-\x7e]*$/);
  });
});

describe.skipIf(!win)('the shared task script, run for real', () => {
  it('loads, and says what state a task is in (missing, elsewhere) without touching anything', () => {
    const out = ps(`. '${here('kdops-task.ps1')}'; Get-KdOpsTaskState -Dir 'C:\\no\\such\\folder' -Name 'KDOpsTest-does-not-exist'`);
    expect(out).toBe('missing');
  });
  it('registers a start-up task with all three triggers and never two copies, then removes it (a throwaway task name, never the real one)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kd-task-'));
    const name = `KDOpsTest-${process.pid}`;
    try {
      const out = ps(`
        . '${here('kdops-task.ps1')}'
        $n = '${name}'; $d = '${dir.replace(/'/g, "''")}'
        try {
          Register-KdOpsTask -Dir $d -Name $n -EveryMinutes 3
          $t = Get-ScheduledTask -TaskName $n
          'state=' + (Get-KdOpsTaskState -Dir $d -Name $n)
          'elsewhere=' + (Get-KdOpsTaskState -Dir 'C:\\other' -Name $n)
          'triggers=' + @($t.Triggers).Count
          'repeat=' + (@($t.Triggers | Where-Object { $_.Repetition.Interval -eq 'PT3M' }).Count)
          'logon=' + (@($t.Triggers | Where-Object { $_.CimClass.CimClassName -eq 'MSFT_TaskLogonTrigger' }).Count)
          'wake=' + (@($t.Triggers | Where-Object { $_.CimClass.CimClassName -eq 'MSFT_TaskEventTrigger' -and $_.Subscription -match 'Power-Troubleshooter' }).Count)
          'instances=' + $t.Settings.MultipleInstances
          'timelimit=' + $t.Settings.ExecutionTimeLimit
        } finally { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }
        'gone=' + (-not (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue))`);
      const got = Object.fromEntries(out.split(/\r?\n/).map((l) => l.split('=')));
      expect(got).toMatchObject({ state: 'ok', elsewhere: 'elsewhere', triggers: '3', repeat: '1', logon: '1', wake: '1', instances: 'IgnoreNew', timelimit: 'PT0S', gone: 'True' });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);
  it('knows an older task (no keep-alive) is outdated, so the starter can renew it by itself', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kd-old-'));
    const name = `KDOpsTestOld-${process.pid}`;
    try {
      const out = ps(`
        . '${here('kdops-task.ps1')}'
        $n = '${name}'; $d = '${dir.replace(/'/g, "''")}'
        try {
          $a = New-ScheduledTaskAction -Execute (Get-Command powershell).Source -Argument "-File \`"$d\\run-crew-daemon.ps1\`""
          Register-ScheduledTask -TaskName $n -Action $a -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME) -Force | Out-Null
          'before=' + (Get-KdOpsTaskState -Dir $d -Name $n)
          Register-KdOpsTask -Dir $d -Name $n
          'after=' + (Get-KdOpsTaskState -Dir $d -Name $n)
        } finally { Unregister-ScheduledTask -TaskName $n -Confirm:$false -ErrorAction SilentlyContinue }`);
      expect(out.split(/\r?\n/)).toEqual(['before=outdated', 'after=ok']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);
  it('Repair refuses to start the agents on a PC they were stopped on purpose, and on one that was never set up', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kd-repair-'));
    try {
      const run = () => ps(`. '${here('kdops-task.ps1')}'; Invoke-KdOpsRepair -Dir '${dir.replace(/'/g, "''")}' | Out-Null`);
      expect(run()).toContain('not set up on this PC yet');
      writeFileSync(join(dir, 'crew-daemon.env'), 'KEY_CFO=crew_x\n');
      writeFileSync(join(dir, 'stopped.flag'), 'x');
      expect(run()).toContain('stopped on this PC on purpose');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60_000);
});

describe.skipIf(!win)('the starter, run for real in an isolated copy (no keys, no auto-update, its own lock port)', () => {
  it('starts the agents program, and Windows accepts the keep-awake request (a refused or broken request is logged)', async () => {
    const { copyFileSync, existsSync } = await import('node:fs');
    const { spawn } = await import('node:child_process');
    const { createServer } = await import('node:net');
    const dir = mkdtempSync(join(tmpdir(), 'kd-starter-'));
    for (const f of ['crew-daemon.mjs', 'crew-call.mjs', 'crew-guard.mjs', 'run-crew-daemon.ps1', 'kdops-task.ps1']) copyFileSync(here(f), join(dir, f));
    const port = await new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
    const child = spawn('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(dir, 'run-crew-daemon.ps1')], { env: { ...process.env, LOCK_PORT: String(port), AUTO_UPDATE: '0', CREW_ENV_FILE: join(dir, 'none.env') }, stdio: 'ignore', windowsHide: true });
    try {
      const log = join(dir, 'crew-daemon.log');
      let text = '';
      for (let i = 0; i < 40 && !/Crew daemon started/.test(text); i++) { await new Promise((r) => setTimeout(r, 500)); text = existsSync(log) ? readFileSync(log, 'utf8') : ''; }
      expect(text).toContain('run-script: starting the agents program');
      expect(text).toContain('Crew daemon started');
      expect(text).not.toMatch(/stay awake/);
    } finally {
      try { execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
      await new Promise((r) => setTimeout(r, 500));
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
