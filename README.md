## 📄 Research Publication

This project is backed by a **peer-reviewed research paper** accepted for **presentation and publication** at **ASIACON 2026 (Asian Conference on Innovation in Technology)**.

**📌 Paper Title**
**DataSonar: A Real-Time Data Pipeline Quality Monitoring & Anomaly Detection Platform**

**🏛️ Conference**
ASIACON 2026 – Asian Conference on Innovation in Technology

**📖 Research Paper**
👉 https://drive.google.com/file/d/1qU0DQiFB3Nt7UA5GDso4TG7aDrOikPoD/view?usp=drive_link

> This publication presents the architecture, design decisions, and implementation of **DataSonar**, a distributed platform for real-time data quality monitoring, pipeline observability, and anomaly detection.

### Citation

```text
DataSonar: A Real-Time Data Pipeline Quality Monitoring & Anomaly Detection Platform.
Accepted for presentation and publication at ASIACON 2026
(Asian Conference on Innovation in Technology).
```



# 🔍 DataSonar

> Real-time data pipeline quality monitoring & anomaly detection platform

[![CI](https://github.com/CodeGod25/DataSonar/actions/workflows/ci.yml/badge.svg)](https://github.com/CodeGod25/DataSonar/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## 🎯 Problem

Bad data costs companies an average of **$12.9 million annually** (Gartner). Data pipeline failures go undetected for hours, there's no real-time visibility into data quality, and compliance suffers from data integrity issues.

## 💡 Solution

DataSonar monitors data pipelines in real-time, detects anomalies using ML, and provides instant alerts with root cause analysis.

### Key Features

- **Real-time Ingestion** — Stream pipeline metadata via Kafka
- **6-Dimension Quality Scoring** — Completeness, accuracy, consistency, timeliness, validity, uniqueness
- **ML Anomaly Detection** — Isolation Forest, EWMA + Z-score, DBSCAN
- **Instant Alerts** — RabbitMQ-powered notifications with deduplication
- **CSV Upload** — Pick a CSV file in the dashboard; it sends events to Ingestion
- **Schema History** — Each pipeline keeps its last schema. Field adds, removes and type changes appear in the Schema evolution card
- **Database Connector** — Read rows from a PostgreSQL or MySQL database with a read-only SELECT query, on a schedule or on demand
- **Metric Alert Rules** — Alert when a pipeline value (quality score, record count, anomalies, no events) crosses a threshold
- **Account Security** — Email verification, password reset, API key rotation, rate limits
- **ML Model Management** — See model status and baseline stats, and retrain from the dashboard
- **Interactive Dashboard** — Next.js real-time monitoring UI
- **Full Observability** — Prometheus, Grafana, ELK Stack, and container log shipping
- **One-Click Local Package** — Zip with Docker Compose, source, and start/stop scripts

## 🏗️ Architecture

```
[Data Sources] → [Kafka] → [Quality Engine] → [Anomaly Detector]
                                                       ↓
[Dashboard] ← [Dashboard API] ← [Alert Service] ← [RabbitMQ]
```

## 🛠️ Tech Stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | Next.js, React, TailwindCSS, Recharts |
| **API Gateway** | Node.js, Express, JWT, Prisma |
| **Streaming** | Apache Kafka (KafkaJS), RabbitMQ |
| **ML/Quality** | Python, FastAPI, scikit-learn, Pandas |
| **Databases** | PostgreSQL, MongoDB, Redis |
| **Model storage** | Local filesystem (`LocalModelStorage`) |
| **Observability** | Prometheus, Grafana, ELK Stack |
| **DevOps** | Docker, Kubernetes, GitHub Actions |

## 📦 Project Structure

```
datasonar/
├── services/
│   ├── gateway/            # API Gateway (Node.js + Express + Prisma)
│   ├── ingestion/          # Data Ingestion (Node.js + KafkaJS)
│   ├── quality-engine/     # Quality Scoring (Python + FastAPI)
│   ├── anomaly-detector/   # ML Detection (Python + FastAPI)
│   ├── alert-service/      # Alerting (Node.js + RabbitMQ)
│   └── dashboard-api/      # Dashboard Backend (Node.js + Express)
├── frontend/               # Dashboard UI (Next.js)
├── infra/                  # Kubernetes & Terraform configs
├── monitoring/             # Prometheus, Grafana, ELK configs
├── docs/                   # Architecture docs & ADRs
└── scripts/                # Utility scripts
```

## 🚀 Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 20+
- Python 3.11+
- Git

### Run Locally

```bash
# Clone the repository
git clone https://github.com/CodeGod25/DataSonar.git
cd DataSonar

# Start all infrastructure services
docker-compose up -d

# Verify everything is running
docker-compose ps
```

### Start and stop everything (Docker)

The frontend and all services run in Docker. Only Docker Desktop is needed.

Windows: double-click `Start-DataSonar.cmd`, or run:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-datasonar.ps1
```

macOS and Linux:

```bash
chmod +x start-datasonar.sh
./start-datasonar.sh
```

The launcher starts all services in Docker, checks Kafka and API health, and
opens http://localhost:3000. If Kafka reports stale metadata, it resets the
Kafka and ZooKeeper volumes and starts them again. Stop with
`Stop-DataSonar.cmd` or `./stop-datasonar.sh`.

### Downloadable local package

`package-datasonar.ps1` builds `dist/DataSonar-Local.zip` and copies it and
the Windows installer (if one was built) to `frontend/public/downloads/`. The
landing page then offers **Download local app** and **Windows installer (.exe)**
links. The zip also contains the installer when it exists.

```powershell
powershell -ExecutionPolicy Bypass -File .\package-datasonar.ps1
```

The zip contains the compose file, source, monitoring configs, start/stop
scripts for Windows, macOS, and Linux, and `READ-ME-FIRST.txt`. On the target
PC, unzip it and run `Start-DataSonar.cmd` or `./start-datasonar.sh`. The first
start builds the images on the target PC, so it needs internet. Later starts
are faster.

### Windows installer (optional)

`build-installer.ps1` builds `dist/DataSonar-Setup-1.0.0.exe` with Inno Setup 6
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

This makes `dist/DataSonar-Setup-1.0.0-private.exe` and
`dist/DataSonar-Local-private.zip`. They are not copied to the web download
folder. Keep them private: anyone who has the file can read the mail password.

### Published Docker images (GitHub Container Registry)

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

### Ports and Environment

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

Alert rules saved on the Alert rules page are read by the alert service from
Postgres. The rule destination is used for each channel:

- `EMAIL` sends through the SMTP server in `SMTP_CONN_STRING`. Locally this is
  Mailpit, so test emails appear at http://localhost:8025.
- `SLACK` posts a Block Kit message to the rule destination, which must be a
  Slack incoming webhook URL (`https://hooks.slack.com/services/...`). To get
  one, open https://api.slack.com/apps, create an app, turn on **Incoming
  Webhooks**, add a webhook to your channel, and paste the URL in the rule.
  The rule form shows this link when you pick `SLACK`. `SLACK_WEBHOOK_URL` in
  the environment is an optional fallback for rules with an empty destination.
- `WEBHOOK` posts the alert JSON to the rule destination URL with the
  `X-DataSonar-Event: alert` header.

Each delivery attempt is stored in the `alert_deliveries` table in Postgres.
The Delivery log page (`/settings/deliveries`) lists recent attempts with
status `SENT`, `FAILED`, or `SUPPRESSED` and the error for failed sends. The
page refreshes every 15 seconds and has status, channel, and page filters.
The Gateway exposes `GET /api/v1/alert-deliveries?limit=50&offset=0&status=FAILED&channel=SLACK`
for this log. Old delivery rows are deleted after `DELIVERY_RETENTION_DAYS`
(default 30). Failed sends retry with a growing delay (`ALERT_MAX_RETRIES`,
default 3) and then move to the RabbitMQ dead letter queue.

### Dashboard tools

- **Upload CSV** (`/upload`) reads a CSV file in the browser, infers column
  types, shows a preview, and sends one event to
  `POST INGESTION_API_URL/ingest`. Limits: 5 MB and 5,000 rows per file. The
  score then flows through Quality Engine and Anomaly Detector as usual.
- **Alert rules** (`/settings/alerts`) has a **Send test** button on each rule.
  It sends one sample alert to the rule destination, skips filters and the
  cooldown, and records the result in the Delivery log.
- **ML models** (`/ml`) lists the models saved on disk: loaded state, baseline
  stats, history points, drift flag, file sizes, and a **Retrain** button
  (EDITOR or ADMIN). Model files live in the `anomaly-models` Docker volume.
  On first start the Anomaly Detector pre-trains the three baseline profiles,
  so the page has data right away. The Anomaly Detector API serves
  `GET /api/v1/models` and `POST /api/v1/models/{sourceId}/retrain` on port
  8002. Dashboard API proxies them at `/api/models` behind the login token.

### Accounts, roles, and admin pages

- Roles: `VIEWER` can read. `EDITOR` can also change pipelines and alert rules.
  `ADMIN` can delete pipelines, manage users, and read the audit log.
- The first account on a new install becomes `ADMIN`. Later accounts start as
  `VIEWER`. In the local Docker stack `EMAIL_VERIFICATION_REQUIRED=false`, so
  new accounts can sign in at once. Leave it `true` on a real server; new
  accounts then open the link in their verification email first.
- Admins see two extra pages: **Users** (`/settings/users`) changes roles and
  account status, and **Audit log** (`/settings/audit`) lists sign-ins and
  changes to pipelines, alert rules, API keys, and users. Old audit rows are
deleted after `AUDIT_RETENTION_DAYS` (default 90).
- **Forgot password** (`/forgot-password`) sends a 15-minute reset link by
  SMTP. Locally the email appears in Mailpit at http://localhost:8025.
  Gateway email settings: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`,
  `SMTP_SECURE`, `SMTP_FROM`, and `FRONTEND_URL`. For a real SMTP server set
  host, port, user, pass, and from. Use `SMTP_SECURE=true` for port 465
  (implicit TLS); port 587 uses STARTTLS with `SMTP_SECURE=false`.
- **Email verification:** new accounts receive a 24-hour verification link and
  cannot sign in until they open it. The `/verify-email` page verifies the
  token and can send a new link. Existing accounts were marked verified by the
  `20260225000000_email_verification` migration. Verification emails use the
  same SMTP settings as password reset.
- **Rate limits:** login allows 10 failed tries per 15 minutes per IP address,
  signup allows 20 accounts per hour, and password or verification-link
  requests allow 5 per 15 minutes. A refresh token is tied to the current
  password hash, so it stops working after a password change or reset.
- **API keys** are created on the Account page, and can be rotated or revoked
  there. Rotation gives a new secret and revokes the old key at once. Set
  `INGESTION_REQUIRE_API_KEY=true` on the ingestion service to require the
  `X-Api-Key` header on `/api/v1/ingest` and `/api/v1/ingest/batch`. Ingestion
  checks the key through the Gateway (`GATEWAY_URL`, `INTERNAL_API_TOKEN`).
- The dashboard API REST routes and the WebSocket need a Gateway JWT
  (shared `JWT_SECRET`). The alert service API routes require the
  `x-alert-service-token` header (`ALERT_SERVICE_TOKEN`, required in
  production).

Production defaults fail closed. When `NODE_ENV=production`, the gateway and
Dashboard API refuse to start without a strong `JWT_SECRET`. The gateway and
ingestion also need a strong `INTERNAL_API_TOKEN`, and the gateway and alert
service need a strong `ALERT_SERVICE_TOKEN`. Ingestion requires
`INGESTION_REQUIRE_API_KEY=true`. Create an API key on the Account page before
you enable the check. The seed script needs `SEED_ADMIN_PASSWORD` in
production and skips demo users and pipelines unless `SEED_DEMO_DATA=true`.

Copy `frontend/.env.example` to `frontend/.env` before you run the frontend:

```bash
cp frontend/.env.example frontend/.env
```

### Observability Stack

Prometheus, Grafana, Elasticsearch, Logstash, Kibana, Vector, and the
`kibana-setup` helper run under the optional `observability` profile. All six
application services expose Prometheus metrics at `/metrics`, including the
Anomaly Detector on port 8002.

```bash
docker compose --profile observability up -d
```

| Tool | URL | Credentials |
|------|-----|-------------|
| Prometheus | http://localhost:9090 | none |
| Grafana | http://localhost:3005 | admin / datasonar_grafana |
| Kibana | http://localhost:5601 | none |

- Prometheus scrapes gateway, dashboard-api, ingestion, alert-service,
  quality-engine, and anomaly-detector from the Docker network. The Grafana
  datasource and two dashboards, `DataSonar Overview` (request rate, uptime,
  5xx rate, quality-engine consumer) and `DataSonar Services` (anomaly events
  and alerts per second, gateway routes, 4xx rate, alert-service and ingestion
  routes), load from `monitoring/grafana`. Dashboard files are provisioned, so
  edits made in the Grafana UI are not saved.
- Vector (`monitoring/elk/vector`) reads Docker container logs through the
  Docker socket and sends them as JSON lines to Logstash TCP port 5000. It
  skips the monitoring containers so their own logs do not loop. Logstash
  writes events to the `datasonar-logs-*` index.
- The `kibana-setup` one-shot container creates the `DataSonar logs` data view
  (`datasonar-logs-*`, time field `@timestamp`) when the profile starts. In
  Kibana open **Analytics → Discover**, pick **DataSonar logs**, and filter by
  `service` (for example `service: datasonar-gateway`) to read logs from every
  container in one place.
- To stop only the monitoring services:
  `docker compose --profile observability stop prometheus grafana elasticsearch logstash kibana vector kibana-setup`.
  A plain `docker compose stop` stops the whole project.

Elasticsearch, Logstash, and Kibana need about 1.2 GB of memory together. On a
small Docker VM (2 GB), stop the app stack before you start ELK, or run ELK on a
larger machine.

### Database Connector

A pipeline with source type `database` can read rows from an external
PostgreSQL or MySQL/MariaDB database. The connector runs inside
`ingestion-service` and reads from the pipeline's `sourceConfig`:

```json
{
  "engine": "postgres",
  "host": "db.company.local",
  "port": 5432,
  "database": "sales",
  "user": "readonly_user",
  "password": "secret",
  "ssl": false,
  "query": "SELECT id, customer_id, amount, status, created_at FROM orders",
  "intervalSeconds": 300,
  "maxRows": 500
}
```

- In the dashboard, open **Pipelines → New pipeline**, choose `database`, fill in
the connection fields, and click **Test connection**. The same fields appear
when you edit a database pipeline.
- The query must be one `SELECT` or `WITH` statement. The connector runs it in a
read-only transaction, takes a row count, and keeps up to `maxRows` rows
(default 500, max 5000) as the event sample. The event is sent to Kafka like any
other ingestion event.
- `intervalSeconds` is the schedule. Use `0` for manual runs only. The pipeline
status must be `ACTIVE`. On the pipeline page, **Run now** runs one connector
pass and shows the last result, rows read, and any error.
- Connection details, including the password, are stored in the DataSonar
PostgreSQL database (`pipelines.source_config`). Use a read-only database user
with access only to the tables you want to check.
- Last run state is stored in the `connector_state` table (gateway migration).
- API: `POST /api/v1/pipelines/connector/test` (test details),
`POST /api/v1/pipelines/:id/connector/run` (run now), and
`GET /api/v1/pipelines/:id/connector` (status). Writes need the EDITOR or ADMIN
role. Ingestion calls the connector routes with `INTERNAL_API_TOKEN`.

### Schema History

The quality engine saves the last schema of each pipeline in the `schema_snapshots`
collection in MongoDB. On each new event it compares the schema with the saved one.
When a field is added, removed or changes type, it writes a row to `schema_events`.
The pipeline detail page shows the latest rows in the **Schema evolution** card.

- The schema comes from the event `schema` field. If the event has no `schema`,
the quality engine builds one from the records (first non-null value per field).
- The first schema for a pipeline is the baseline. It records no events.
- An event with zero rows is ignored, so it does not remove fields.
- If a schema change is found, the event is marked `schemaChanged` for the
anomaly detector.

### Metric Alert Rules

The **Alert rules** page has a second section, **Alert rules on metrics**. A
metric rule watches one pipeline value and sends an alert to its own channel and
destination when the value crosses a threshold:

| Metric | Value checked in the window |
|--------|-----------------------------|
| `quality_score` | Latest composite quality score, 0-100 |
| `record_count` | Total records in quality reports |
| `anomaly_count` | Anomalies detected |
| `no_events` | Fires when no quality report arrived in the window |

- Set the pipeline name (leave empty to check all pipelines), condition
  (`lt` or `gt`), threshold, window in minutes, severity, channel
  (`EMAIL`, `SLACK`, `WEBHOOK`), destination, and cooldown.
- `alert-service` evaluates active rules every 60 seconds
  (`METRIC_RULES_INTERVAL_MS`). A rule fires at most once per source during its
  cooldown. Sent and failed alerts appear in the **Delivery log**.
- Use **Send test** on a rule to check its destination without a real trigger.
- Data comes from the `quality_reports` and `anomalies` collections in MongoDB.
  Anomaly alerts and metric alerts use separate rule tables
  (`alert_configs` and `metric_alert_rules`).
- API: `GET/POST/PATCH/DELETE /api/v1/metric-alert-rules` and
  `POST /api/v1/metric-alert-rules/:id/test`. The alert service also exposes
  `POST /api/v1/metric-rules/evaluate` (protected by `ALERT_SERVICE_TOKEN`) to
  evaluate all rules once now.

### Kubernetes and Terraform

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

### Tests and CI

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

## 📅 Development Roadmap

- [x] Project setup & folder structure
- [x] Docker Compose infrastructure
- [x] Ingestion Service (Kafka)
- [x] Gateway Service (Auth + API)
- [x] Quality Engine (FastAPI)
- [x] Anomaly Detection (ML)
- [x] Alert Service (RabbitMQ)
- [x] Dashboard (Next.js)
- [x] Observability (Prometheus + ELK)
- [x] Database connector (PostgreSQL, MySQL)
- [x] Alert rules on metrics
- [x] Kubernetes deployment

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## 👤 Author

**Om Singh** — [@om-singh-D](https://github.com/om-singh-D)
