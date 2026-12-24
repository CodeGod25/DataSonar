# Setup and run

## Prerequisites

- Docker Desktop (running). The app stack needs only Docker.
- Optional for development: Node.js 20+, Python 3.11+, Git.

## Start and stop files

| File | Use it when |
|------|-------------|
| `Start-DataSonar.cmd` | Windows, double-click. Starts all services and opens http://localhost:3000 |
| `start-datasonar.ps1` | Windows, same start from PowerShell |
| `stop-datasonar.ps1` / `Stop-DataSonar.cmd` | Windows, stop all services |
| `start-datasonar.sh` / `stop-datasonar.sh` | macOS and Linux |
| `Reset-DataSonar.cmd` | Windows, delete all app data (Docker volumes). Asks first. Files and `.env` stay |
| `docker-compose.registry.yml` | Pull the published GHCR images and skip the local build |
| `build-installer.ps1` | Build the Windows installer (needs Inno Setup 6) |
| `package-datasonar.ps1` | Build `dist/DataSonar-Local.zip` and refresh web downloads |

The launcher starts all services in Docker, checks Kafka and API health, and
opens http://localhost:3000. If Kafka reports stale metadata, it resets the
Kafka and ZooKeeper volumes and starts them again.

## Run from source (development)

```bash
git clone https://github.com/CodeGod25/DataSonar.git
cd DataSonar
docker compose up -d
docker compose ps
```

Copy `frontend/.env.example` to `frontend/.env` before you run the frontend on
the host:

```bash
cp frontend/.env.example frontend/.env
```

## Downloadable local package

`package-datasonar.ps1` builds `dist/DataSonar-Local.zip` and copies it and the
Windows installer (if one was built) to `frontend/public/downloads/`. The
landing page then offers **Download local app** and **Windows installer (.exe)**
links. The zip also contains the installer when it exists.

```powershell
powershell -ExecutionPolicy Bypass -File .\package-datasonar.ps1
```

The zip contains the compose file, source, docs, monitoring configs, start/stop/
reset scripts, and `READ-ME-FIRST.txt`. On the target PC, unzip it and run
`Start-DataSonar.cmd` or `./start-datasonar.sh`. The first start builds the
images on the target PC, so it needs internet. Later starts are faster.

## Windows installer (optional)

`build-installer.ps1` builds `dist/DataSonar-Setup-1.0.4.exe` with Inno Setup 6
from the staged package in `dist/DataSonar-Local`. Install Inno Setup 6 from
https://jrsoftware.org/isdl.php first. The installer installs for the current
user, adds Start/Stop shortcuts, and needs no administrator rights.

```powershell
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
```

The installer is unsigned by default, so Windows SmartScreen shows a warning.
To sign it, install the Windows SDK (`signtool.exe`), set a code-signing
certificate, and run the script again:

```powershell
$env:SIGN_CERT_PFX = 'C:\path\to\cert.pfx'
$env:SIGN_CERT_PASS = 'your-cert-password'
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
```

A trusted certificate must come from a certificate authority. A self-made
certificate only removes the warning on PCs that trust it.

To carry your email (SMTP) settings to a new PC, build a private package that
includes your local `.env`:

```powershell
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1 -WithEnv
```

This makes `dist/DataSonar-Setup-1.0.4-private.exe` and
`dist/DataSonar-Local-private.zip`. They are not copied to the web download
folder. Keep them private: anyone who has the file can read the mail password.

## Published Docker images (GitHub Container Registry)

The `Publish Images` workflow (`.github/workflows/publish-images.yml`) builds
and pushes all seven application images to GitHub Container Registry. It runs
on a `v*` tag push or manually from **Actions → Publish Images → Run workflow**.
Images have the form
`ghcr.io/<github-owner>/datasonar-<service>:latest` and `:sha-<commit>`.

To run a PC from the published images without a local build, use the registry
override file on top of `docker-compose.yml`:

```bash
docker compose -f docker-compose.yml -f docker-compose.registry.yml pull
docker compose -f docker-compose.yml -f docker-compose.registry.yml up -d --no-build
```

If your GitHub owner is not `CodeGod25`, change the image names in
`docker-compose.registry.yml`. A new package in GHCR is private by default;
make the packages public in GitHub if other people should pull them without a
login (`docker login ghcr.io` is needed for private packages).

## Ports

| Service | Local URL |
|---------|-----------|
| Frontend | http://localhost:3000 |
| Gateway API | http://localhost:3100/api/v1 (docs at http://localhost:3100/api/docs) |
| Ingestion API | http://localhost:3001 |
| Dashboard API | http://localhost:4001 |
| Quality Engine | http://localhost:8000 |
| Anomaly Detector (ML API) | http://localhost:8002 (health at `/health`, metrics at `/metrics`) |
| Alert Service | http://localhost:8003 |
| Mailpit (local mail catcher) | http://localhost:8025 (SMTP on port 1025) |
| Kafka UI | http://localhost:8090 (optional: `docker compose --profile tools up -d kafka-ui`) |
| RabbitMQ UI | http://localhost:15672 (`datasonar` / `datasonar_secret`) |

## Send one test event with curl

```bash
curl -X POST http://localhost:3001/api/v1/ingest \
  -H "Content-Type: application/json" \
  -d '{
    "sourceId": "orders-stream",
    "sourceName": "Orders",
    "sourceType": "stream",
    "eventType": "snapshot",
    "timestamp": "2026-01-01T00:00:00.000Z",
    "data": {
      "schema": { "id": "integer", "amount": "float" },
      "records": [{ "id": 1, "amount": 42.5 }],
      "recordCount": 1
    }
  }'
```

You can also use the **Upload CSV** page in the dashboard.

## Production defaults

Production defaults fail closed. When `NODE_ENV=production`, the gateway and
Dashboard API refuse to start without a strong `JWT_SECRET`. The gateway and
ingestion also need a strong `INTERNAL_API_TOKEN`, and the gateway and alert
service need a strong `ALERT_SERVICE_TOKEN`. Ingestion requires
`INGESTION_REQUIRE_API_KEY=true`. Create an API key on the Account page before
you enable the check. The seed script needs `SEED_ADMIN_PASSWORD` in
production and skips demo users and pipelines unless `SEED_DEMO_DATA=true`.

## Kubernetes and Terraform

- Raw manifests: `infra/k8s/base` with overlays in `infra/k8s/overlays/{dev,staging,prod}`
- Helm chart: `infra/helm/datasonar`
- Terraform (Kubernetes + Helm providers): `infra/terraform`

```bash
# The dev overlay includes a placeholder Secret for local clusters.
kubectl apply -k infra/k8s/overlays/dev

# The staging and prod overlays remove the placeholder Secret.
# Create datasonar-secrets with strong values before you apply them.
kubectl apply -k infra/k8s/overlays/prod

# Helm: set every value under secrets.*. The chart fails when one is empty.
helm upgrade --install datasonar infra/helm/datasonar --namespace datasonar --create-namespace \
  --set secrets.DATABASE_URL='postgresql://...' \
  --set secrets.MONGODB_URI='mongodb://...' \
  --set secrets.INGESTION_TELEMETRY_MONGODB_URI='mongodb://...' \
  --set secrets.REDIS_PASSWORD='...' \
  --set secrets.RABBITMQ_URL='amqp://...' \
  --set secrets.JWT_SECRET='...' \
  --set secrets.INTERNAL_API_TOKEN='...' \
  --set secrets.ALERT_SERVICE_TOKEN='...' \
  --set secrets.POSTGRES_PASSWORD='...' \
  --set secrets.MONGO_INITDB_ROOT_PASSWORD='...' \
  --set secrets.RABBITMQ_DEFAULT_PASS='...'
```

Checks used so far: `kubectl kustomize` builds all overlays, `helm lint` and
`helm template` pass for the chart, and `terraform init -backend=false` plus
`terraform validate` pass for `infra/terraform`. A live cluster deploy was not
run locally.

## Tests and CI

`.github/workflows/ci.yml` runs tests for ingestion, gateway, alert service,
dashboard API, frontend, quality engine, and anomaly detector. Locally:

```bash
cd services/alert-service && npm test && npm run build
cd services/dashboard-api && npm test && npm run build
cd frontend && npm test && npx tsc --noEmit
cd services/quality-engine && pytest
cd services/anomaly-detector && pytest
```

Browser end-to-end tests use Playwright against the running local stack:

```bash
cd frontend && npm run test:e2e
```

The tests check the package download link, sign in, the Upload CSV and ML
models pages, the Alert rules page, and a CSV upload to Ingestion. Default
login is `admin@datasonar.io` / `admin123!`; set `E2E_EMAIL`, `E2E_PASSWORD`,
or `E2E_BASE_URL` to use another account or address. To use an installed Edge
or Chrome instead of downloading Playwright browsers, set `PW_CHANNEL=msedge`
or `PW_CHANNEL=chrome`.

Docker builds use BuildKit cache mounts for npm and pip, `.dockerignore` files
per service, and `node:22-alpine`. Node images install production dependencies
only, and the gateway keeps the Prisma CLI at runtime so migrations do not
download it at container start.
