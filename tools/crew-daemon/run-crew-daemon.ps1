# Starts the Crew daemon and starts it again whenever it stops (it stops itself after it updated to a newer version of main, exit code 75).
# Used by install-startup.ps1; you can also run it by hand:  powershell -ExecutionPolicy Bypass -File run-crew-daemon.ps1
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$node = (Get-Command node -ErrorAction Stop).Source
Set-Location $here
while ($true) {
  & $node (Join-Path $here 'crew-daemon.mjs')
  Start-Sleep -Seconds 3
}
