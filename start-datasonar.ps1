$ErrorActionPreference = 'Stop'

function Wait-KafkaHealthy {
    param(
        [int]$MaxAttempts = 30
    )

    for ($attempt = 1; $attempt -le $MaxAttempts; $attempt++) {
        $statusRaw = docker inspect -f "{{.State.Status}}" datasonar-kafka 2>$null
        $healthRaw = docker inspect -f "{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" datasonar-kafka 2>$null

        if ($statusRaw) {
            $status = $statusRaw.Trim()
            $health = $healthRaw.Trim()

            if ($status -eq 'running' -and $health -eq 'healthy') {
                return $true
            }

            if ($status -eq 'exited') {
                return $false
            }
        }

        Start-Sleep -Seconds 2
    }

    return $false
}

function Test-KafkaMetadataError {
    $logs = docker logs datasonar-kafka --tail 200 2>&1 | Out-String
    return $logs -match 'InconsistentClusterIdException|NodeExistsException|KeeperErrorCode = NodeExists'
}

function Repair-KafkaMetadataError {
    docker compose rm -sf kafka zookeeper | Out-Null
    $volumes = docker volume ls -q | Where-Object { $_ -match 'kafka-data|zookeeper-data|zookeeper-log' }
    foreach ($volume in $volumes) { docker volume rm $volume | Out-Null }
    docker compose up -d zookeeper kafka | Out-Null
}

$services = 'postgres mongodb redis zookeeper kafka rabbitmq dashboard-api ingestion quality-engine gateway anomaly-detector alert-service frontend mailpit'

Write-Host "[DataSonar] Starting services..." -ForegroundColor Cyan
docker compose up -d postgres mongodb redis zookeeper kafka rabbitmq dashboard-api ingestion quality-engine gateway anomaly-detector alert-service frontend mailpit

Write-Host "[DataSonar] Checking Kafka health..." -ForegroundColor Cyan
if (-not (Wait-KafkaHealthy -MaxAttempts 30)) {
    if (Test-KafkaMetadataError) {
        Write-Host "[DataSonar] Kafka stale metadata detected. Running self-heal..." -ForegroundColor Yellow
        Repair-KafkaMetadataError

        if (-not (Wait-KafkaHealthy -MaxAttempts 30)) {
            throw "Kafka self-heal ran, but kafka is still not healthy. Check: docker logs datasonar-kafka --tail 200"
        }

        docker compose up -d postgres mongodb redis zookeeper kafka rabbitmq dashboard-api ingestion quality-engine gateway anomaly-detector alert-service frontend mailpit
    } else {
        throw "Kafka failed to start. Check: docker logs datasonar-kafka --tail 200"
    }
}

Write-Host "[DataSonar] Kafka status: healthy" -ForegroundColor Green

Write-Host "[DataSonar] Checking dashboard-api health..." -ForegroundColor Cyan
$health = $null
$maxAttempts = 20
for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    try {
        $health = Invoke-RestMethod "http://localhost:4001/health"
        break
    } catch {
        Start-Sleep -Seconds 2
    }
}

if (-not $health) {
    throw "dashboard-api health check failed after $maxAttempts attempts."
}

Write-Host "[DataSonar] dashboard-api status: $($health.status)" -ForegroundColor Green

Write-Host "[DataSonar] Checking ingestion service health..." -ForegroundColor Cyan
$health = $null
$maxAttempts = 20
for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    try {
        $health = Invoke-RestMethod "http://localhost:3001/health"
        break
    } catch {
        Start-Sleep -Seconds 2
    }
}

if (-not $health) {
    throw "ingestion service health check failed after $maxAttempts attempts."
}

Write-Host "[DataSonar] ingestion service status: $($health.status)" -ForegroundColor Green

Write-Host "[DataSonar] Checking gateway service health..." -ForegroundColor Cyan
$health = $null
$maxAttempts = 20
for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    try {
        $health = Invoke-RestMethod "http://localhost:3100/health"
        break
    } catch {
        Start-Sleep -Seconds 2
    }
}

if (-not $health) {
    throw "gateway service health check failed after $maxAttempts attempts."
}

Write-Host "[DataSonar] gateway service status: $($health.status)" -ForegroundColor Green

Write-Host "[DataSonar] Opening browser at http://localhost:3000" -ForegroundColor Cyan
Start-Process "http://localhost:3000"

Write-Host "[DataSonar] Done. Use .\stop-datasonar.ps1 (or Stop-DataSonar.cmd) to stop services." -ForegroundColor Green
