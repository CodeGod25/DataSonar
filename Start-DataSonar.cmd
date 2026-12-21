@echo off
setlocal
cd /d "%~dp0"
echo Starting DataSonar...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-datasonar.ps1"
echo.
if errorlevel 1 (
  echo DataSonar did not start. Read the error above.
) else (
  echo DataSonar is running at http://localhost:3000
)
pause
