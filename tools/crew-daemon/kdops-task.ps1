# Shared by the one-click setup, install-startup.ps1 and "Start KD Ops agents": the Windows task that keeps the Crew daemon alive, and the helpers to restart it.
# Run it on its own with -Repair to make sure the agents are installed to start by themselves and are running right now (restart-agents.cmd does that).
# Plain ASCII on purpose: Windows PowerShell 5.1 reads a file without a byte-order mark as ANSI.
param([switch]$Repair)

$script:KdTask = 'KDOps Crew daemon'
$script:KdEvery = 2   # minutes between the "is it still running?" checks

function Get-KdOpsNodeProcesses {
  Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*crew-daemon.mjs*' }
}

# Stops every copy of the agents on this PC: the program AND the little loop that would start it again. -KeepDir leaves the copy that lives in that folder alone.
function Stop-KdOpsDaemons {
  param([string]$KeepDir = '')
  $keep = if ($KeepDir) { $KeepDir.TrimEnd('\') + '\' } else { '' }
  $all = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    $_.ProcessId -ne $PID -and $_.CommandLine -and (
      ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*crew-daemon.mjs*') -or
      ($_.Name -like 'powershell*' -and $_.CommandLine -like '*run-crew-daemon.ps1*'))
  })
  foreach ($p in ($all | Where-Object { -not $keep -or $_.CommandLine.IndexOf($keep, [StringComparison]::OrdinalIgnoreCase) -lt 0 })) {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

# While plugged in, never go to sleep (a sleeping PC cannot run the agents). The screen may still turn off. Battery settings are not touched.
function Set-KdOpsAwake {
  try { & powercfg /change standby-timeout-ac 0 | Out-Null; & powercfg /change hibernate-timeout-ac 0 | Out-Null } catch { }
}

# The task starts at sign-in, again every 2 minutes (a copy that is still running is left alone), and again the moment the PC wakes from sleep.
function Register-KdOpsTask {
  param([Parameter(Mandatory)][string]$Dir, [string]$Name = $script:KdTask, [int]$EveryMinutes = $script:KdEvery)
  $ps = (Get-Command powershell -ErrorAction Stop).Source
  $action = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Dir\run-crew-daemon.ps1`"" -WorkingDirectory $Dir
  $triggers = @(
    (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME),
    (New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $EveryMinutes))
  )
  try {
    $cls = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
    $wake = New-CimInstance -CimClass $cls -ClientOnly
    $wake.Enabled = $true
    $wake.Subscription = '<QueryList><Query Id="0" Path="System"><Select Path="System">*[System[Provider[@Name=''Microsoft-Windows-Power-Troubleshooter''] and EventID=1]]</Select></Query></QueryList>'
    $triggers += $wake
  } catch { }
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew
  Register-ScheduledTask -TaskName $Name -Action $action -Trigger $triggers -Settings $settings -Description 'Runs the AI executives on this PC' -Force | Out-Null
}

# 'ok' = installed the way it should be, 'outdated' = installed but without the keep-alive (an older setup), 'elsewhere' = it starts a copy in another folder, 'missing' = not installed.
function Get-KdOpsTaskState {
  param([Parameter(Mandatory)][string]$Dir, [string]$Name = $script:KdTask)
  $t = Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue
  if (-not $t) { return 'missing' }
  $arg = (($t.Actions | Select-Object -First 1).Arguments)
  if (-not $arg -or $arg.IndexOf(($Dir.TrimEnd('\') + '\run-crew-daemon.ps1'), [StringComparison]::OrdinalIgnoreCase) -lt 0) { return 'elsewhere' }
  $repeats = @($t.Triggers | Where-Object { $_.Repetition -and $_.Repetition.Interval }).Count -ge 1
  if ($repeats -and "$($t.Settings.MultipleInstances)" -eq 'IgnoreNew') { return 'ok' }
  return 'outdated'
}

# A shortcut on the Desktop: double-click it whenever the agents are not connected.
function Install-KdOpsShortcut {
  param([Parameter(Mandatory)][string]$Dir)
  try {
    $cmd = Join-Path $Dir 'restart-agents.cmd'
    if (-not (Test-Path $cmd)) { return }
    $desk = [Environment]::GetFolderPath('Desktop')
    if (-not $desk -or -not (Test-Path $desk)) { return }
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $desk 'Start KD Ops agents.lnk'))
    $lnk.TargetPath = $cmd
    $lnk.WorkingDirectory = $Dir
    $lnk.Description = 'Starts the KD Ops agents on this PC if they are not running'
    $lnk.Save()
  } catch { }
}

# Starts the task and waits until the agent program is really running. Returns $true when it is.
function Start-KdOpsAgents {
  param([string]$Name = $script:KdTask, [int]$WaitSeconds = 30)
  if (-not (@(Get-KdOpsNodeProcesses).Count)) { try { Start-ScheduledTask -TaskName $Name -ErrorAction Stop } catch { } }
  $until = (Get-Date).AddSeconds($WaitSeconds)
  while ((Get-Date) -lt $until) {
    if (@(Get-KdOpsNodeProcesses).Count) { return $true }
    Start-Sleep -Seconds 1
  }
  return $false
}

# Makes sure the agents are installed to start by themselves and are running now. Safe to run any time, as often as you like.
function Invoke-KdOpsRepair {
  param([Parameter(Mandatory)][string]$Dir)
  Write-Host ''
  if (Test-Path (Join-Path $Dir 'stopped.flag')) {
    Write-Host 'The agents were stopped on this PC on purpose. To use this PC for the agents again, open Settings in KD Ops, press "Set up a computer", and open the file it downloads.' -ForegroundColor Yellow
    return $false
  }
  if (-not (Test-Path (Join-Path $Dir 'crew-daemon.env'))) {
    Write-Host 'The agents are not set up on this PC yet. In KD Ops open Settings, press "Set up a computer", and open the file it downloads.' -ForegroundColor Yellow
    return $false
  }
  $state = Get-KdOpsTaskState -Dir $Dir
  if ($state -ne 'ok') { Write-Host 'Making the agents start by themselves again...'; Register-KdOpsTask -Dir $Dir }
  Stop-KdOpsDaemons -KeepDir $Dir
  Set-KdOpsAwake
  Install-KdOpsShortcut -Dir $Dir
  Write-Host 'Starting the agents...'
  if (Start-KdOpsAgents) {
    Write-Host 'Done. The agents are running. In KD Ops they show as connected within a minute or two.' -ForegroundColor Green
    return $true
  }
  Write-Host 'The agents did not start. Take a screenshot of this window and send it to Claude.' -ForegroundColor Red
  return $false
}

if ($Repair) {
  $null = Invoke-KdOpsRepair -Dir (Split-Path -Parent $MyInvocation.MyCommand.Path)
}
