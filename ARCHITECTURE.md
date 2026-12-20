# DataSonar Architecture & Workflow Details

DataSonar is a distributed, real-time data pipeline quality monitoring and anomaly detection platform. It uses a microservices architecture driven by event-streaming (Kafka) and message-queueing (RabbitMQ) to ingest, validate, score, and alert on data pipeline characteristics.

---

## 1. System Components

The system is split into multiple independent services, robust infrastructure backing, and a frontend client.

### 1.1 Microservices (`/services`)

*   **Ingestion Service (`/services/ingestion`)**
    *   **Role:** The front-door for all incoming data events.
    *   **Tech Stack:** Node.js, Express, Zod (Validation), KafkaJS.
    *   **Responsibilities:** 
        *   Receives incoming JSON payloads via the `/api/v1/ingest` and `/batch` endpoints.
        *   Validates the structure of the incoming data against known schemas.
        *   If valid, publishes the event to the `datasonar.raw-events` Kafka topic.
        *   If invalid, responds with a 400 (if synchronous) alongside validation errors, and routes the bad payload to the `datasonar.dead-letter` Kafka topic.
        *   When `INGESTION_REQUIRE_API_KEY=true`, checks the `X-Api-Key` header against the gateway before accepting an event.

*   **Quality Engine (`/services/quality-engine`)**
    *   **Role:** Processes raw data to compute data quality metrics.
    *   **Tech Stack:** Python, Kafka-Python, PyMongo.
    *   **Responsibilities:**
        *   Consumes events from the `datasonar.raw-events` Kafka topic.
        *   Evaluates metrics like completeness (null checks), accuracy, data type mismatches, and other domain-specific quality rules.
        *   Persists calculated scores into the MongoDB database (in collections like `quality_scores` and `schema_events`).
        *   Prepares data state for subsequent anomaly evaluation.

*   **Anomaly Detector (`/services/anomaly-detector`)**
    *   **Role:** The ML intelligence layer that flags unusual behavior.
    *   **Tech Stack:** Python, Scikit-Learn/PyTorch (ML), Kafka-Python, RabbitMQ (Pika), local model storage.
    *   **Responsibilities:**
        *   Consumes quality scores from the `datasonar.quality-scores` Kafka topic.
        *   Loads and saves models on the local filesystem (`LocalModelStorage`). No object storage service is used.
        *   Evaluates metrics over time to detect anomalies (e.g., sudden drop in record counts, spike in null values).
        *   When an anomaly is confirmed, it stores the anomaly record in MongoDB (`anomalies` collection).
        *   Publishes an alert event to RabbitMQ on the `alerts.exchange` exchange with the routing key `alert.anomaly.detected`.

*   **Alert Service (`/services/alert-service`)**
    *   **Role:** Notification dispatcher and deduplicator.
    *   **Tech Stack:** Node.js, RabbitMQ, Redis, PostgreSQL.
    *   **Responsibilities:**
        *   Consumes message events from the RabbitMQ `alerts.anomaly.queue`.
        *   Reads active alert rules from the `alert_configs` table in Postgres and matches severity and source.
        *   Uses Redis to deduplicate alerts per rule, with the rule cooldown (default 15 minutes) started only after a successful send.
        *   Dispatches notifications through Email (SMTP), Slack incoming webhooks, or HTTP webhooks.
        *   Retries failed sends with a growing delay (3 tries by default), then moves the message to the dead letter queue.
        *   Stores each attempt (`SENT`, `FAILED`, `SUPPRESSED`) in the `alert_deliveries` table. The Delivery log page reads it through the Gateway.

*   **Dashboard API (`/services/dashboard-api`)**
    *   **Role:** Serves the frontend Next.js app and handles real-time updates.
    *   **Tech Stack:** Node.js, Express, Prisma (ORM for Postgres), Mongoose, WebSockets.
    *   **Responsibilities:**
        *   Provides REST endpoints for the frontend to query historical data, quality scores, and system configuration. API calls and WebSocket connections need a gateway JWT.
        *   Queries both PostgreSQL (relational configs, user data) and MongoDB (timeseries quality metrics, anomaly records).
        *   Maintains a WebSocket connection (`ws://`) to broadcast live events, anomalies, and ingestion statistics directly to the frontend.

*   **API Gateway (`/services/gateway`)** *(If active)*
    *   **Role:** Central routing and unified access point.
    *   **Responsibilities:** Handles routing, JWT authentication, role checks (`ADMIN`, `EDITOR`, `VIEWER`), API keys, rate limiting, admin user management, and the audit log. Audit entries are written for sign-ins and changes to pipelines, alert rules, API keys, and users.

### 1.2 Frontend (`/frontend`)
*   **Tech Stack:** Next.js (React), Tailwind CSS.
*   **Responsibilities:** 
    *   Provides an interactive UI summarizing data health.
    *   Consumes the REST API and subscribes to WebSockets for real-time dashboards (pipelines, alerts, anomalies).

---

## 2. Infrastructure Backing

The system heavily relies on various stateful backends deployed via Docker/Kubernetes/Helm:

*   **Apache Kafka & Zookeeper:**
    *   **Topics:** `datasonar.raw-events`, `datasonar.dead-letter`, `datasonar.quality-scores`.
    *   **Purpose:** High-throughput, distributed event bus decoupling ingestion from processing.
*   **RabbitMQ:**
    *   **Purpose:** Pub/Sub message broker built specifically for reliable alerting. Separates ML anomaly evaluation from network-dependent webhook/Slack dispatching.
*   **MongoDB:**
    *   **Purpose:** Primary NoSQL data store for unstructured/semi-structured timeseries data (quality scores, anomaly traces, schema change events).
*   **PostgreSQL:**
    *   **Purpose:** Relational database mapping out system configurations, pipeline definitions, and user data.
*   **Redis:**
    *   **Purpose:** In-memory key-value store utilized primarily for fast alert deduplication (TTL rate-limiting) and session caching.

---

## 3. The End-to-End Workflow

### Phase 1: Ingestion & Validation (The "Front Door")
1.  An external system pushes JSON pipeline data to `http://<ingestion-host>:3001/api/v1/ingest`.
2.  **Ingestion Service** evaluates the `schema`. 
    *   **Healthy Path:** Payload is valid. Service returns `202 Accepted`. Payload is serialized and sent to Kafka topic `datasonar.raw-events`.
    *   **Unhealthy Path (Attack Mode):** Payload fails validation (e.g., negative record count). Service returns `400 Bad Request` and routes the corrupt data + error context to Kafka topic `datasonar.dead-letter`.

### Phase 2: Processing & Scoring
3.  **Quality Engine** continuously polls `datasonar.raw-events`.
4.  It unpacks the event, runs statistical profiling and rule checks.
5.  It writes the resulting `quality_score` payload into MongoDB.

### Phase 3: Anomaly Detection
6.  **Anomaly Detector** processes the incoming scores/events.
7.  It loads its current ML model state from local storage (`LocalModelStorage`).
8.  If the new score deviates significantly from historical predictions, it flags an anomaly.
9.  The anomaly is written to MongoDB contextually.
10. An event payload is pushed to **RabbitMQ** mapping to `alert.anomaly.detected`.

### Phase 4: Alerting & Deduplication
11. **Alert Service** picks up the message from RabbitMQ.
12. It checks each active rule in **Postgres** and checks **Redis**: "Did this rule already send this alert inside its cooldown?"
    *   If **Yes**: The attempt is logged as `SUPPRESSED`.
    *   If **No**: It sends through the rule channel (Email, Slack, or Webhook), starts the cooldown only after a successful send, and logs `SENT` or `FAILED`. Failed messages are retried with a delay and then sent to the dead letter queue.

### Phase 5: Consumption & Visualization (The User Loop)
13. Meanwhile, the **Dashboard API** monitors databases and/or message queues.
14. The Next.js **Frontend** has an open WebSocket connection with the Dashboard API.
15. When the user visits the dashboard, historical data is fetched via REST (Postgres/Mongo mapping).
16. As new anomalies or ingestion stats occur, they are pushed over WebSocket allowing the UI charts and alert panels to update in real-time without page reloads.
