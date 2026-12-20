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

[![CI](https://github.com/om-singh-D/DataSonar/actions/workflows/ci.yml/badge.svg)](https://github.com/om-singh-D/DataSonar/actions)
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
- **Interactive Dashboard** — Next.js real-time monitoring UI
- **Full Observability** — Prometheus, Grafana, ELK Stack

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
git clone https://github.com/om-singh-D/DataSonar.git
cd DataSonar

# Start all infrastructure services
docker-compose up -d

# Verify everything is running
docker-compose ps
```

### Start Full App (PowerShell)

Use the launcher script to start Docker services, check API health, open the dashboard, and run the frontend dev server.

```powershell
powershell -ExecutionPolicy Bypass -File .\start-datasonar.ps1
```

### Ports and Environment

| Service | Local URL |
|---------|-----------|
| Frontend | http://localhost:3000 |
| Gateway API | http://localhost:3100/api/v1 (docs at http://localhost:3100/api/docs) |
| Ingestion API | http://localhost:3001 |
| Dashboard API | http://localhost:4001 |
| Quality Engine | http://localhost:8000 |
| Alert Service | http://localhost:8003 |
| Mailpit (local mail catcher) | http://localhost:8025 (SMTP on port 1025) |

Alert rules saved on the Alert rules page are read by the alert service from
Postgres. The rule destination is used for each channel:

- `EMAIL` sends through the SMTP server in `SMTP_CONN_STRING`. Locally this is
  Mailpit, so test emails appear at http://localhost:8025.
- `SLACK` posts a Block Kit message to the rule destination, which must be a
  Slack incoming webhook URL (`https://hooks.slack.com/services/...`).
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

### Accounts, roles, and admin pages

- Roles: `VIEWER` can read. `EDITOR` can also change pipelines and alert rules.
  `ADMIN` can delete pipelines, manage users, and read the audit log.
- Admins see two extra pages: **Users** (`/settings/users`) changes roles and
  account status, and **Audit log** (`/settings/audit`) lists sign-ins and
  changes to pipelines, alert rules, API keys, and users. Old audit rows are
deleted after `AUDIT_RETENTION_DAYS` (default 90).
- **Forgot password** (`/forgot-password`) sends a 15-minute reset link by
  SMTP. Locally the email appears in Mailpit at http://localhost:8025.
  Gateway email settings: `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_USER`,
  `SMTP_PASS`, and `FRONTEND_URL`.
- **API keys** are created on the Account page. Set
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

Prometheus, Grafana, Elasticsearch, Logstash, and Kibana run under the optional
`observability` profile. Each service exposes Prometheus metrics at `/metrics`.

```bash
docker compose --profile observability up -d prometheus grafana elasticsearch logstash kibana
```

| Tool | URL | Credentials |
|------|-----|-------------|
| Prometheus | http://localhost:9090 | none |
| Grafana | http://localhost:3005 | admin / datasonar_grafana |
| Kibana | http://localhost:5601 | none |

The Grafana datasource and the `DataSonar Overview` dashboard load from
`monitoring/grafana`. Logstash listens for JSON lines on TCP port 5000 and writes
to the `datasonar-logs-*` index. Prometheus scrapes all five services from the
Docker network.

Elasticsearch, Logstash, and Kibana need about 1.2 GB of memory together. On a
small Docker VM (2 GB), stop the app stack before you start ELK, or run ELK on a
larger machine.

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
- [x] Kubernetes deployment

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## 👤 Author

**Om Singh** — [@om-singh-D](https://github.com/om-singh-D)
