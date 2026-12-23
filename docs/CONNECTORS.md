# Data sources and dashboard tools

## Upload CSV

**Upload CSV** (`/upload`) reads a CSV file in the browser, infers column
types, shows a preview, and sends one event to
`POST INGESTION_API_URL/ingest`. Limits: 5 MB and 5,000 rows per file. The
score then flows through Quality Engine and Anomaly Detector as usual.

The page keeps a list of the last 10 sends from this browser (file name,
pipeline ID, rows, time). The list is stored in the browser only, not on the
server.

## CSV export

- **Pipelines** (`/pipelines`) has **Export CSV** for the filtered quality
  report (pipeline, source, status, events, quality score, last event).
- **Pipeline detail** has **Export report** for the six quality dimensions and
  the overall score.
- **Anomalies** (`/anomalies`) has **Export CSV** for the current filter.

## Database Connector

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
  pass and shows the last result, rows read, the last run time, and any error.
  The page also shows the schedule (for example `Every 5 min`, `Manual only`,
  or `Paused`).
- Connection details, including the password, are stored in the DataSonar
  PostgreSQL database (`pipelines.source_config`). Use a read-only database user
  with access only to the tables you want to check.
- Last run state is stored in the `connector_state` table (gateway migration).
- API: `POST /api/v1/pipelines/connector/test` (test details),
  `POST /api/v1/pipelines/:id/connector/run` (run now), and
  `GET /api/v1/pipelines/:id/connector` (status and schedule). Writes need the
  EDITOR or ADMIN role. Ingestion calls the connector routes with
  `INTERNAL_API_TOKEN`.

## Schema History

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

## ML models

**ML models** (`/ml`) lists the models saved on disk: loaded state, baseline
stats, history points, drift flag, file sizes, and a **Retrain** button
(EDITOR or ADMIN). Model files live in the `anomaly-models` Docker volume.
On first start the Anomaly Detector pre-trains the three baseline profiles,
so the page has data right away. The Anomaly Detector API serves
`GET /api/v1/models` and `POST /api/v1/models/{sourceId}/retrain` on port
8002. Dashboard API proxies them at `/api/models` behind the login token.

## Seed account

The seed script (`services/gateway/prisma/seed.ts`) creates demo accounts
(`admin@datasonar.io` / `admin123!`, `viewer@datasonar.io` / `viewer123!`) only
when you run it. A fresh install starts with no accounts; the first sign-up
becomes the admin. See the README for the seed command.
