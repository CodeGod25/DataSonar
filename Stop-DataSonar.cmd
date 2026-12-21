@echo off
setlocal
cd /d "%~dp0"
echo Stopping DataSonar...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0stop-datasonar.ps1"
echo.
pause
