# Starts the Crew daemon every time you sign in to Windows (hidden, as you), and starts it now. It updates itself from main and restarts (run-crew-daemon.ps1 starts it again).
# Run this ONCE more after pulling the version that has run-crew-daemon.ps1; after that you never need to update the daemon by hand.
# Remove it with:  Unregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node -ErrorAction Stop).Source
$ps = (Get-Command powershell -ErrorAction Stop).Source
if (-not (Test-Path (Join-Path $here 'crew-daemon.env'))) { Write-Host "Put crew-daemon.env (downloaded from Crew > Team) in $here first."; exit 1 }
$action = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$here\run-crew-daemon.ps1`"" -WorkingDirectory $here
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
try { Stop-ScheduledTask -TaskName "KDOps Crew daemon" -ErrorAction SilentlyContinue } catch { }
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object { $_.CommandLine -like "*crew-daemon.mjs*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Register-ScheduledTask -TaskName "KDOps Crew daemon" -Action $action -Trigger $trigger -Settings $settings -Description "Runs the AI executives on this PC" -Force | Out-Null
Start-ScheduledTask -TaskName "KDOps Crew daemon"
Write-Host "The Crew daemon is installed and running. Log: $here\crew-daemon.log"
