@echo off
setlocal
cd /d "%~dp0"
echo WARNING: This deletes all DataSonar data in Docker volumes.
echo Accounts, pipelines, reports, anomalies, and history will be removed.
echo Project files and .env stay.
echo.
choice /C YN /M "Delete all DataSonar data now"
if errorlevel 2 (
  echo Cancelled.
  pause
  exit /b 0
)
docker compose down -v --remove-orphans
echo.
echo DataSonar data deleted. Run Start-DataSonar.cmd to start a fresh install.
pause
