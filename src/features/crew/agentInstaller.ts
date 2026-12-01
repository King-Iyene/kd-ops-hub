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
  $lines = @(
${keyLines},
    "UPDATE_URL=$url",
    "ENGINEER_WORK_DIR=$b/work",
    "ACCOUNTS_DIR=$b/accounts"
  )
  Set-Content -Path (Join-Path $base 'crew-daemon.env') -Value $lines -Encoding ASCII

  Say 'Step 5 of 5: making the agents start by themselves'
  try { Stop-ScheduledTask -TaskName '${TASK}' -ErrorAction SilentlyContinue } catch { }
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like '*crew-daemon.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  $ps = (Get-Command powershell).Source
  $action = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \`"$base\\run-crew-daemon.ps1\`"" -WorkingDirectory $base
  # starts at sign-in AND is re-checked every 5 minutes, so if the program ever stops (sleep, crash, update) it comes back by itself
  $trigger = @((New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME), (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)))
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
  # never go to sleep while plugged in (a sleeping PC cannot run the agents); the screen may still turn off
  try { powercfg /change standby-timeout-ac 0; powercfg /change hibernate-timeout-ac 0 } catch { }
  Register-ScheduledTask -TaskName '${TASK}' -Action $action -Trigger $trigger -Settings $settings -Description 'Runs the AI executives on this PC' -Force | Out-Null
  Start-ScheduledTask -TaskName '${TASK}'

  Say 'Done. The agents are running on this PC and will start by themselves whenever Windows starts.'
  Write-Host 'You can close this window. In Crew HQ the PC shows as connected within a minute.' -ForegroundColor Green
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
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like '*crew-daemon.mjs*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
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
