@echo off
rem "Start KD Ops agents": double-click it any time the agents show as not connected (after the PC was off or asleep, or if they stopped).
rem It makes sure the agents start by themselves and are running now. It is safe to run as often as you like.
title Start the KD Ops agents
echo Starting the KD Ops agents on this PC...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0kdops-task.ps1" -Repair
echo.
pause
