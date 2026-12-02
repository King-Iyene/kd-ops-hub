# Starts the Crew daemon and starts it again whenever it stops: after an update (exit code 75) or after any crash.
# Used by the start-up task; you can also run it by hand:  powershell -ExecutionPolicy Bypass -File run-crew-daemon.ps1
# Plain ASCII on purpose: Windows PowerShell 5.1 reads a file without a byte-order mark as ANSI.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node -ErrorAction Stop).Source
Set-Location $here
$log = Join-Path $here 'crew-daemon.log'
function Write-KdLog([string]$m) { try { Add-Content -Path $log -Value ("{0} run-script: {1}" -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ'), $m) } catch { } }

# Keep the PC awake while the agents run: Windows will not put it to sleep because nobody touched it (the screen may still turn off).
# It is released by Windows itself the moment this script ends, so nothing is left changed on the PC.
try {
  Add-Type -Namespace KdOps -Name Power -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);' -ErrorAction Stop
  $was = [KdOps.Power]::SetThreadExecutionState([uint32]2147483649)   # ES_CONTINUOUS (0x80000000) + ES_SYSTEM_REQUIRED (1); 0 back means Windows refused
  if ($was -eq 0) { Write-KdLog 'Windows refused the request to stay awake' }
} catch { Write-KdLog ("could not ask Windows to stay awake: " + $_.Exception.Message) }

# An older setup started this without the keep-alive. The program updates itself, so this repairs the start-up task by itself: no new setup file needed.
try {
  . (Join-Path $here 'kdops-task.ps1')
  $state = Get-KdOpsTaskState -Dir $here
  if ($state -eq 'outdated') { Register-KdOpsTask -Dir $here; Write-KdLog 'start-up task renewed: it now checks every 2 minutes and on wake from sleep' }
  # only the folder the start-up task really runs gets the desktop shortcut (a copy started by hand elsewhere must not re-point it)
  if ($state -eq 'ok' -or $state -eq 'outdated') { Install-KdOpsShortcut -Dir $here }
} catch { Write-KdLog ("could not check the start-up task: " + $_.Exception.Message) }

while ($true) {
  $began = Get-Date
  Write-KdLog 'starting the agents program'
  & $node (Join-Path $here 'crew-daemon.mjs')
  $code = $LASTEXITCODE
  if ($code -eq 76) { Write-KdLog 'the agents already run on this PC (another copy holds the lock): this starter stops'; exit 0 }
  if ($code -ne 75) { Write-KdLog ("the agents program ended with code ${code} - starting it again") }
  # a program that ends at once, again and again, is not hammered: wait longer before the next try
  $ranFor = ((Get-Date) - $began).TotalSeconds
  Start-Sleep -Seconds $(if ($ranFor -lt 30) { 30 } else { 3 })
}
