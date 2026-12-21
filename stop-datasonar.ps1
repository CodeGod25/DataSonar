$ErrorActionPreference = 'Stop'

Write-Host "[DataSonar] Stopping Docker services..." -ForegroundColor Cyan
docker compose down --remove-orphans

Write-Host "[DataSonar] Stopped." -ForegroundColor Green
