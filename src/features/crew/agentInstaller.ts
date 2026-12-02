// The one-click setup file for a Windows PC. The owner presses a button in Settings and a single file (KDOps-Agents-Setup.cmd) downloads; double-clicking it installs and starts the agents:
// no commands to type, no Git, no copy of the code. It is built in the owner's browser, with that PC's own keys inside, so the keys are never shown or sent anywhere else.
// What it does, in order: installs the free programs the agents need (Node.js, Git, Claude Code) if missing, asks for the Claude sign-in once, downloads the agent program from the website,
// saves the keys, and makes the agents start by themselves whenever Windows starts. The agent program then keeps itself up to date from the website.
import publishRaw from '../../../tools/crew-daemon/publish.json?raw';

export const AGENT_FILES_ID: string = (JSON.parse(publishRaw) as { id: string }).id;
const TASK = 'KDOps Crew daemon';

/** Windows runs a .cmd line by line and stops at `exit /b`; the PowerShell below it is read from the file by the first line. */
const CMD_HEAD = [
  '@echo off',
  'title KD Ops agents - set up this PC',
  'powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = Get-Content -LiteralPath \'%~f0\' -Raw; Invoke-Expression $t.Substring($t.LastIndexOf(\'#PS-START\'))"',
  'echo.',
  'pause',
  'exit /b',
  '#PS-START',
];

const safeKey = (k: string) => /^[A-Za-z0-9_]+$/.test(k);
const safeSlug = (s: string) => /^[a-z][a-z0-9_]{1,30}$/.test(s);
const safeOrigin = (o: string) => /^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(o);

export function buildInstaller({ origin, keys }: { origin: string; keys: Record<string, string> }): string {
  if (!safeOrigin(origin)) throw new Error('The website address looks wrong, so the setup file was not made.');
  const entries = Object.entries(keys);
  if (entries.length === 0) throw new Error('There are no keys to put in the setup file.');
  for (const [slug, key] of entries) if (!safeSlug(slug) || !safeKey(key)) throw new Error('A key has characters it should not have, so the setup file was not made.');
  const keyLines = entries.map(([slug, key]) => `    'KEY_${slug.toUpperCase()}=${key}'`).join(',\n');
  const url = `${origin}/agent-files/${AGENT_FILES_ID}`;
  const ps = `$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Say($m) { Write-Host ''; Write-Host $m -ForegroundColor Cyan }
function Refresh-Path { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }
function Has($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
try {
  $base = Join-Path $env:LOCALAPPDATA 'KDOpsAgents'
  $url = '${url}'
  Say 'KD Ops agents: setting up this PC. It takes a few minutes. Please do not close this window.'

  Say 'Step 1 of 5: the free programs the agents need'
  if (-not (Has 'node')) { Write-Host 'Installing Node.js...'; winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements | Out-Null; Refresh-Path }
  if (-not (Has 'node')) { throw 'Node.js could not be installed by itself. Install it from nodejs.org, then double-click this file again.' }
  if (-not (Has 'git')) { Write-Host 'Installing Git...'; winget install -e --id Git.Git --silent --accept-package-agreements --accept-source-agreements | Out-Null; Refresh-Path }
  if (-not (Has 'claude')) { Write-Host 'Installing Claude Code...'; npm install -g '@anthropic-ai/claude-code' | Out-Null; Refresh-Path }
  if (-not (Has 'claude')) { throw 'Claude Code could not be installed by itself. Tell Claude what this window shows.' }

  Say 'Step 2 of 5: your Claude account'
  $signedIn = $false
  try { $st = (claude auth status --json | ConvertFrom-Json); $signedIn = ($st.loggedIn -eq $true) } catch { }
  if (-not $signedIn) { Write-Host 'A browser window opens. Sign in to Claude with the account the agents should use, then come back to this window.'; claude auth login }

  Say 'Step 3 of 5: downloading the agents'
  New-Item -ItemType Directory -Force -Path $base | Out-Null
  $m = Invoke-RestMethod -UseBasicParsing "$url/manifest.json"
  foreach ($f in $m.files) { Invoke-WebRequest -UseBasicParsing "$url/$($f.name)" -OutFile (Join-Path $base $f.name) }

  Say 'Step 4 of 5: saving the private keys on this PC'
  $b = $base -replace '\\\\', '/'
  # The Claude sign-in folders stay where they already are: running this again must never make a signed-in account look signed out
  $accounts = "$b/accounts"
  $found = @()
  $prevEnv = Join-Path $base 'crew-daemon.env'
  if (Test-Path $prevEnv) { $found += @(Get-Content $prevEnv | ForEach-Object { if ($_ -match '^ACCOUNTS_DIR=(.+)$') { $Matches[1].Trim() } }) }
  $found += (Join-Path $env:USERPROFILE 'crew-accounts')
  foreach ($d in $found) { if ($d -and (Test-Path $d) -and @(Get-ChildItem $d -Directory -ErrorAction SilentlyContinue).Count -gt 0) { $accounts = $d -replace '\\\\', '/'; break } }
  $lines = @(
${keyLines},
    "UPDATE_URL=$url",
    "ENGINEER_WORK_DIR=$b/work",
    "ACCOUNTS_DIR=$accounts"
  )
  Set-Content -Path $prevEnv -Value $lines -Encoding ASCII

  Say 'Step 5 of 5: making the agents start by themselves, and stay on'
  . (Join-Path $base 'kdops-task.ps1')
  Remove-Item -LiteralPath (Join-Path $base 'stopped.flag') -ErrorAction SilentlyContinue
  Stop-KdOpsDaemons
  Set-KdOpsAwake
  Register-KdOpsTask -Dir $base
  Install-KdOpsShortcut -Dir $base
  if (-not (Start-KdOpsAgents)) { throw 'The agents did not start on this PC. Take a screenshot of this window and send it to Claude.' }

  Say 'Done. The agents are running on this PC. They start by themselves when Windows starts, are checked every 2 minutes, and start again after the PC wakes from sleep.'
  Write-Host 'If KD Ops ever shows that the agents are not connected, double-click "Start KD Ops agents" on this PC desktop. You can close this window now.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host ('Something went wrong: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Take a screenshot of this window and send it to Claude.'
}`;
  return [...CMD_HEAD, ps].join('\r\n').replace(/\r?\n/g, '\r\n') + '\r\n';
}

/** The other one-click file: stops the agents on a PC that should no longer run them (an old PC), and removes the start-up task. Nothing else is deleted. */
export function buildRemover(): string {
  const ps = `try {
  Write-Host 'Stopping the KD Ops agents on this PC...'
  try { Stop-ScheduledTask -TaskName '${TASK}' -ErrorAction SilentlyContinue } catch { }
  try { Unregister-ScheduledTask -TaskName '${TASK}' -Confirm:$false -ErrorAction SilentlyContinue } catch { }
  # the program AND the little loop that starts it again, twice, in case one was started in between
  foreach ($round in 1, 2) {
    Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -and (($_.Name -eq 'node.exe' -and $_.CommandLine -like '*crew-daemon.mjs*') -or ($_.Name -like 'powershell*' -and $_.CommandLine -like '*run-crew-daemon.ps1*')) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Seconds 2
  }
  # so the "Start KD Ops agents" shortcut on this PC does not bring them back by mistake
  try { $dir = Join-Path $env:LOCALAPPDATA 'KDOpsAgents'; if (Test-Path $dir) { Set-Content -Path (Join-Path $dir 'stopped.flag') -Value 'Stopped on purpose. Run the setup file again to use this PC for the agents.' } } catch { }
  Write-Host 'Done. The agents no longer run on this PC.' -ForegroundColor Green
} catch { Write-Host ('Something went wrong: ' + $_.Exception.Message) -ForegroundColor Red }`;
  return [...CMD_HEAD.map((l) => l.replace('set up this PC', 'stop the agents on this PC')), ps].join('\r\n').replace(/\r?\n/g, '\r\n') + '\r\n';
}

/** Saves text as a file in the browser (a Blob link), the same way the keys file always was. */
export function saveTextFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
