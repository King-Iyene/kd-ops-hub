@echo off
rem Double-click this once to update the Crew daemon to the newest version and (re)start it. After this one time it updates itself.
cd /d "%~dp0"
echo Updating the Crew daemon...
git pull --ff-only origin main
if errorlevel 1 (
  echo.
  echo The update did not work. Send the lines above to Claude.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-startup.ps1"
echo.
echo Done. The Crew daemon is running the newest version.
pause
