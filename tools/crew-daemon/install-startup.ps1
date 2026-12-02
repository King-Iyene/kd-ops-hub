# Starts the Crew daemon every time you sign in to Windows (hidden, as you), checks every 2 minutes that it is still running, and starts it now.
# It updates itself from main and restarts (run-crew-daemon.ps1 starts it again). Double-click restart-agents.cmd any time the agents are not connected.
# Remove it with:  Unregister-ScheduledTask -TaskName "KDOps Crew daemon" -Confirm:$false
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$null = (Get-Command node -ErrorAction Stop).Source
if (-not (Test-Path (Join-Path $here 'crew-daemon.env'))) { Write-Host "Put crew-daemon.env (downloaded from Crew > Team) in $here first."; exit 1 }
. (Join-Path $here 'kdops-task.ps1')
Stop-KdOpsDaemons
Set-KdOpsAwake
Register-KdOpsTask -Dir $here
Install-KdOpsShortcut -Dir $here
if (Start-KdOpsAgents) { Write-Host "The Crew daemon is installed and running. Log: $here\crew-daemon.log" } else { Write-Host "The Crew daemon did not start. Look at $here\crew-daemon.log"; exit 1 }
