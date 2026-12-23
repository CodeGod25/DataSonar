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

> Real-time data pipeline quality monitoring & anomaly detection platform (v1.0.4)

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
- **Instant Alerts** — RabbitMQ-powered notifications with deduplication, retry, and resend
- **CSV Upload and Export** — Pick a CSV in the dashboard, see recent uploads, and export reports as CSV
- **Schema History** — Each pipeline keeps its last schema. Field adds, removes and type changes appear in the Schema evolution card
- **Database Connector** — Read rows from a PostgreSQL or MySQL database with a read-only SELECT query, on a schedule or on demand
- **Metric Alert Rules** — Alert when a pipeline value crosses a threshold
- **Account Security** — First account is admin, email verification, password reset, API key rotation, rate limits, read-only share link
- **ML Model Management** — See model status and baseline stats, and retrain from the dashboard
- **Interactive Dashboard** — Next.js real-time monitoring UI
- **Full Observability** — Prometheus, Grafana, and an optional ELK Stack
- **One-Click Local Package** — Zip with Docker Compose, source, and start/stop/reset scripts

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
| **Observability** | Prometheus, Grafana, optional ELK Stack |
| **DevOps** | Docker, Kubernetes, GitHub Actions |

## 📚 Documentation

| Guide | Contents |
|-------|----------|
| [docs/SETUP.md](docs/SETUP.md) | Start/stop/reset files, local package, Windows installer, GHCR images, ports, curl event, production defaults, Kubernetes, tests |
| [docs/ACCOUNTS.md](docs/ACCOUNTS.md) | Sign-up and sign-in, first account is admin, email verify, roles, password reset, rate limits, API keys, share link |
| [docs/ALERTS.md](docs/ALERTS.md) | Alert channels (email, Slack, webhook), anomaly rules, metric rules, delivery log and resend |
| [docs/CONNECTORS.md](docs/CONNECTORS.md) | CSV upload history and export, database connector and schedule, schema history, ML models |
| [docs/MONITORING.md](docs/MONITORING.md) | Prometheus, Grafana, optional ELK stack (heavy; start only when needed) |

## 🚀 Quick Start

1. Install Docker Desktop and start it.
2. On Windows, double-click `Start-DataSonar.cmd`. On macOS or Linux, run `./start-datasonar.sh`.
3. Open http://localhost:3000 and sign up. **The first account becomes the admin.** On the local stack email verification is off, so you can sign in at once.

Stop with `Stop-DataSonar.cmd` or `./stop-datasonar.sh`. To delete all app data and start fresh on Windows, run `Reset-DataSonar.cmd`.

For all other start files, the package, installer, registry images, and setup details, read [docs/SETUP.md](docs/SETUP.md).

### Seeded demo accounts (optional)

A fresh install has no accounts. To add demo accounts and data, run the seed
script from the host after the database is up:

```bash
cd services/gateway
DATABASE_URL='postgresql://datasonar:datasonar_secret@localhost:5432/datasonar' npm run prisma:seed
```

Demo users: `admin@datasonar.io` / `admin123!` and `viewer@datasonar.io` / `viewer123!`.
In production the seed script needs `SEED_ADMIN_PASSWORD` and skips demo data
unless `SEED_DEMO_DATA=true`.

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
├── docs/                   # Setup, accounts, alerts, connectors, monitoring
└── scripts/                # Utility scripts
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
- [x] Observability (Prometheus + optional ELK)
- [x] Database connector (PostgreSQL, MySQL)
- [x] Alert rules on metrics
- [x] Kubernetes deployment

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

## 👤 Author

**Om Singh** — [@om-singh-D](https://github.com/om-singh-D)
