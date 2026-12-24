param([switch]$WithEnv)

$ErrorActionPreference = 'Stop'

# Build a one-click local package: a zip the user unzips and starts with Start-DataSonar.cmd.
# The package needs only Docker Desktop on the target PC. All services, the frontend included, run in Docker.
# Use -WithEnv to include the local .env (email settings) in a private zip. A private
# build is never copied to the public web download folder.

$root = $PSScriptRoot
$dist = Join-Path $root 'dist'
$stage = Join-Path $dist 'DataSonar-Local'
$zipPath = if ($WithEnv) { Join-Path $dist 'DataSonar-Local-private.zip' } else { Join-Path $dist 'DataSonar-Local.zip' }
$installerExe = Join-Path $dist 'DataSonar-Setup-1.0.4.exe'

Write-Host "[package] Preparing staging folder..." -ForegroundColor Cyan
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

$files = @(
    'docker-compose.yml',
    'docker-compose.registry.yml',
    'build-installer.ps1',
    'start-datasonar.ps1',
    'stop-datasonar.ps1',
    'Start-DataSonar.cmd',
    'Stop-DataSonar.cmd',
    'Reset-DataSonar.cmd',
    'start-datasonar.sh',
    'stop-datasonar.sh',
    '.env.example',
    'README.md'
)

foreach ($file in $files) {
    Copy-Item (Join-Path $root $file) (Join-Path $stage $file)
}

Write-Host "[package] Copying scripts, monitoring config, services and frontend..." -ForegroundColor Cyan

$excludeDirs = 'node_modules', 'dist', 'build', 'coverage', '.next', '__pycache__', '.pytest_cache', '.venv', 'venv', '.git', '.swc', 'downloads'
$excludeFiles = '.env', '.env.local', '*.pyc', '*.pkl', '*.h5', '*.pt', '*.joblib', '*.pickle', '*.tsbuildinfo', '*.log'

function Copy-Tree {
    param([string]$Source, [string]$Target)
    New-Item -ItemType Directory -Path $Target -Force | Out-Null

    Get-ChildItem -LiteralPath $Source -Force | ForEach-Object {
        if ($_.PSIsContainer) {
            if ($excludeDirs -contains $_.Name) { return }
            Copy-Tree -Source $_.FullName -Target (Join-Path $Target $_.Name)
        } else {
            foreach ($pattern in $excludeFiles) {
                if ($_.Name -like $pattern) { return }
            }
            Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $Target $_.Name)
        }
    }
}

Copy-Tree (Join-Path $root 'docs') (Join-Path $stage 'docs')
Copy-Tree (Join-Path $root 'scripts') (Join-Path $stage 'scripts')
Copy-Tree (Join-Path $root 'installer') (Join-Path $stage 'installer')
Copy-Tree (Join-Path $root 'monitoring') (Join-Path $stage 'monitoring')
Copy-Tree (Join-Path $root 'services') (Join-Path $stage 'services')
Copy-Tree (Join-Path $root 'frontend') (Join-Path $stage 'frontend')

# frontend/.env.example is kept so users can create frontend/.env if needed.
if (Test-Path (Join-Path $root 'frontend\.env.example')) {
    Copy-Item (Join-Path $root 'frontend\.env.example') (Join-Path $stage 'frontend\.env.example')
}

$readme = @'
DataSonar Local Package
=======================

Requirements:
- Docker Desktop (running)

Start on Windows:
1. Double-click Start-DataSonar.cmd, or run DataSonar-Setup-1.0.4.exe
   if the installer is in this folder.
2. Wait for the browser to open http://localhost:3000

Start on macOS or Linux:
1. Run: chmod +x start-datasonar.sh
2. Run: ./start-datasonar.sh

The frontend runs in Docker. The first start takes a few minutes: Docker
downloads images and builds the services. Later starts are faster.

Accounts:
Sign up on the login page. The first account on a new install becomes the
ADMIN, so you can manage users, delete pipelines, and read the audit log.
On this local stack email verification is off (EMAIL_VERIFICATION_REQUIRED=false),
so you can sign in at once. Later accounts start as VIEWER.
Alert channels: EMAIL sends to the rule destination, or to the rule owner's own
account email when the destination is empty. New installs use Mailpit
(http://localhost:8025) as the mail server. Set ALERT_SMTP_CONN_STRING in .env
for real email. SLACK posts to a Slack incoming webhook URL, and WEBHOOK posts
the alert JSON to your URL.

Dashboard pages:
- Upload CSV: pick a CSV file, send it to Ingestion, and see recent uploads.
- Alert rules: create a rule and use Send test to check the destination.
- Delivery log: see failed alerts and use Resend.
- ML models: see model status and baseline stats, and retrain a model.
- Account: change password, create, rotate, and revoke API keys.

Send test data:
Use the Upload CSV page, or send one event with curl from docs/SETUP.md.

Stop on Windows: double-click Stop-DataSonar.cmd
Stop on macOS/Linux: ./stop-datasonar.sh
Reset all data (Windows, deletes Docker volumes): double-click Reset-DataSonar.cmd

Optional tools:
Mailpit inbox: http://localhost:8025
Kafka UI (optional, start with: docker compose --profile tools up -d kafka-ui): http://localhost:8090
RabbitMQ UI:   http://localhost:15672  (datasonar / datasonar_secret)

Monitoring and logs (optional, off by default):
docker compose --profile observability up -d
Prometheus: http://localhost:9090
Grafana:    http://localhost:3005  (admin / datasonar_grafana)
Kibana:     http://localhost:5601  (open Analytics > Discover > DataSonar logs)
ELK (Elasticsearch, Logstash, Kibana) needs about 1.2 GB of RAM.
Start it only when you need log search, and stop it when you are done.
'@

Set-Content -Path (Join-Path $stage 'READ-ME-FIRST.txt') -Value $readme -Encoding ASCII

$installerToInclude = if ($WithEnv) { Join-Path $dist 'DataSonar-Setup-1.0.4-private.exe' } else { $installerExe }
if ($WithEnv) {
    $envFile = Join-Path $root '.env'
    if (Test-Path $envFile) {
        Copy-Item $envFile (Join-Path $stage '.env')
        Write-Host "[package] Added .env to the private package. Keep this zip private." -ForegroundColor Yellow
    } else {
        Write-Host "[package] .env not found. The private package has no email settings." -ForegroundColor Yellow
    }
}

Write-Host "[package] Creating zip..." -ForegroundColor Cyan
$zipItems = @(Get-ChildItem -LiteralPath $stage -Force | ForEach-Object { $_.FullName })
if (Test-Path $installerToInclude) {
    $zipItems += $installerToInclude
    Write-Host "[package] Adding installer to the zip: $(Split-Path $installerToInclude -Leaf)" -ForegroundColor Cyan
}
Compress-Archive -Path $zipItems -DestinationPath $zipPath -CompressionLevel Optimal

$sizeMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)

if ($WithEnv) {
    Write-Host "[package] Private build: not copied to the web download folder." -ForegroundColor Yellow
    Write-Host "[package] Done: $zipPath ($sizeMb MB)" -ForegroundColor Green
    return
}

# Put a copy in the web UI so visitors can download it from the site.
$downloadDir = Join-Path $root 'frontend\public\downloads'
New-Item -ItemType Directory -Path $downloadDir -Force | Out-Null
Copy-Item $zipPath (Join-Path $downloadDir 'DataSonar-Local.zip') -Force
Write-Host "[package] Web UI copy: frontend\public\downloads\DataSonar-Local.zip" -ForegroundColor Green
if (Test-Path $installerToInclude) {
    Copy-Item $installerToInclude (Join-Path $downloadDir (Split-Path $installerToInclude -Leaf)) -Force
    Write-Host "[package] Web UI copy: frontend\public\downloads\$(Split-Path $installerToInclude -Leaf)" -ForegroundColor Green
}
Write-Host "[package] Done: $zipPath ($sizeMb MB)" -ForegroundColor Green
