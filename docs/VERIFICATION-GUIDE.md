# DataSonar Full Check Guide

Use this guide to check every part of DataSonar from the start.
Do the steps in order. Each step tells you what to do and what you should see.
Commands are for Git Bash on Windows. On macOS or Linux, the same commands work.

---

## 0. What you need

- Docker Desktop, running.
- A browser.
- For the test commands: Node.js 20+, Python 3.11+, and Git.
- For the installer build: Inno Setup 6.
- For the infra checks: kubectl, Helm, Terraform.
- For the API checks: `curl`. Copy a token by hand when the guide shows `<TOKEN>`.

Ports used: 3000, 3100, 3001, 4001, 4000, 8000, 8002, 8003, 5432, 27018, 6379,
9092, 29092, 2181, 5672, 15672, 8025, 1025, 8090, 9090, 3005, 5601, 9200, 5000.
Close other programs that use these ports.

---

## 1. Start the stack

Windows: double-click `Start-DataSonar.cmd`.
macOS or Linux: `./start-datasonar.sh`.
Or run:

```bash
docker compose up -d
```

Then check all containers:

```bash
docker compose ps
```

Expected: postgres, mongodb, redis, zookeeper, kafka, rabbitmq, mailpit,
quality-engine, anomaly-detector, alert-service, dashboard-api, ingestion,
gateway, and frontend show `Up` (most show `healthy`).
The observability stack is optional. Start it in step 11.

If Kafka fails with an "InconsistentClusterId" or "NodeExists" error, the
start script repairs it. To stop all services, run `Stop-DataSonar.cmd` or
`docker compose stop`.

---

## 2. Health checks

Open these URLs and check each one:

| Service | URL | Expected |
|---------|-----|----------|
| Gateway | http://localhost:3100/health | healthy JSON |
| Gateway docs | http://localhost:3100/api/docs | Swagger page loads |
| Ingestion | http://localhost:3001/health | healthy JSON |
| Dashboard API | http://localhost:4001/health | healthy JSON |
| Quality Engine | http://localhost:8000/health | healthy JSON |
| Anomaly Detector | http://localhost:8002/health | healthy JSON |
| Alert Service | http://localhost:8003/health | healthy JSON |
| Frontend | http://localhost:3000 | landing page loads |
| Mailpit | http://localhost:8025 | inbox page loads |
| Kafka UI (optional; start it with `docker compose --profile tools up -d kafka-ui`) | http://localhost:8090 | broker `datasonar-local` shows |
| RabbitMQ UI | http://localhost:15672 | login `datasonar` / `datasonar_secret` |

Also check metrics on each app service at `/metrics` (for example
http://localhost:3100/metrics). Each should return text starting with `# HELP`.

Quick command for all health endpoints:

```bash
for u in http://localhost:3100/health http://localhost:3001/health http://localhost:4001/health http://localhost:8000/health http://localhost:8002/health http://localhost:8003/health; do echo "$u"; curl -s -o /dev/null -w "%{http_code}\n" "$u"; done
```

Expected: every line prints `200`.

---

## 3. Accounts, roles and security

### 3.1 Log in with an existing account

Open http://localhost:3000 and sign in.

- On a PC that already has data (this PC): use your local account,
  for example `preview-admin@datasonar.io` / `Admin123!pass`.
- A seeded database has `admin@datasonar.io` / `admin123!` and
  `viewer@datasonar.io` / `viewer123!`.
- A brand-new install has no account until you register (see step 3.2).

After login you should see the dashboard overview page.

### 3.2 Register on a fresh install

1. Open http://localhost:3000/register and create an account.
2. Expected on the local stack: the page says your account is ready. No email
   is sent and you can sign in at once, because `EMAIL_VERIFICATION_REQUIRED=false`.
3. Sign in with the new account.

Expected: **the first account on a new database becomes `ADMIN`.** It can open
Users and Audit log. The gateway log prints a warning that email verification
is off.

4. Register a second account. Expected: it is `VIEWER`. It can read pages but
   cannot create or change pipelines or alert rules. It cannot open Users or
   Audit log.

On a real server with `EMAIL_VERIFICATION_REQUIRED=true`, new accounts get a
24-hour link in Mailpit and must open it before sign-in.

### 3.3 Check role limits

1. As VIEWER, try to create a pipeline. Expected: the request is refused (403).
2. Log in as ADMIN. Open **Pipelines -> New pipeline**. Create a test pipeline.
   Expected: it saves.
3. As ADMIN, open **Settings -> Users** (`/settings/users`). Change a user role
   to `EDITOR` or `ADMIN`, then change it back. Expected: it saves. The other
   signed-in user gets the new role on the next API call (the gateway reads the
   user row on each request) and the UI shows it after focus or within 1 minute.
4. Open **Settings -> Audit log** (`/settings/audit`). Expected: you see
   entries for sign-in, pipeline changes, alert rule changes, API key changes,
   and user changes.

### 3.4 Password reset

1. Open http://localhost:3000/forgot-password and enter your email.
2. Open the inbox. Find the reset email. Open the link. By default the gateway
   sends through Mailpit (http://localhost:8025). If your `.env` sets
   `SMTP_HOST` to a real server such as Gmail, check that inbox instead.
3. Set a new password. Log in with the new password.

Expected: the old password no longer works. Old refresh tokens stop working.

### 3.5 Change password and API keys

1. Open **Account** (`/account`). Change the password.
2. On the same page, create an API key. Copy the secret (shown once).
3. Rotate the key. Expected: a new secret is shown, the old key stops working.
4. Revoke the key. Expected: it no longer works.
5. Call the verify endpoint with and without a key:

```bash
curl -s -X POST http://localhost:3100/api/v1/auth/api-keys/verify \
  -H 'Content-Type: application/json' -H 'X-Api-Key: <YOUR_KEY>'
```

Expected: valid key returns success. A wrong key returns an error.

6. Optional: set `INGESTION_REQUIRE_API_KEY=true` in the stack, create a key,
   and send data with and without the `X-Api-Key` header.
   Expected: data is accepted with the key and refused without it.

### 3.6 Rate limits (optional)

Send 11 wrong logins from the same IP within 15 minutes.
Expected: after 10 failed tries, login returns 429 until the window passes.

---

## 4. Core pipeline: send data and see scores

### 4.1 Upload CSV (no script needed)

Open http://localhost:3000/upload, pick a CSV file, and click Send. The old
`end_to_end_test.py` script was removed. The Upload CSV page covers the same
flow and the manual curl in 4.2 still works.

### 4.2 Manual event

```bash
curl -s -X POST http://localhost:3001/api/v1/ingest \
  -H 'Content-Type: application/json' \
  -d '{"sourceId":"manual-test-1","sourceName":"Manual Test","sourceType":"database","eventType":"incremental","timestamp":"2026-12-22T10:00:00Z","data":{"schema":{"id":"integer","name":"string","amount":"number"},"records":[{"id":1,"name":"A","amount":10},{"id":2,"name":"B","amount":20}],"recordCount":2}}'
```

Expected: HTTP 202 and a message with an event ID.

Wait 5 seconds. Then check the score:

```bash
curl -s http://localhost:8000/api/v1/quality/scores/manual-test-1/latest
```

Expected: JSON with `data.score.dimensions` and `data.score.composite_score`.

### 4.3 Dashboard pages

Log in and check these pages:

- **Overview**: totals for pipelines, events, scores, anomalies. No errors.
- **Pipelines**: the list shows the pipelines you created, for example
  `manual-test-1` after the curl in 4.2.
- **Pipeline detail** (`/pipelines/<id>`): quality score card, dimension bars,
  recent events, anomalies, and the **Schema evolution** card load.
- **Anomalies**: after data is scored, anomaly entries appear when the ML
  model flags them. A new source needs some history before it can flag.
- **DLQ**: empty at first. Send a malformed event to Ingestion (for example
  missing `sourceId`) and check that it lands here after retry.
- **ML models** (`/ml`): see step 9.

### 4.4 Streaming checks (optional)

- Kafka UI (optional) http://localhost:8090: topics `datasonar.raw-events`,
  `datasonar.quality-scores`, and `datasonar.dead-letter` exist and get messages.
- RabbitMQ UI: exchange `alerts.exchange` exists after an alert fires.

---

## 5. CSV upload

Open **Upload CSV** (`/upload`).

1. Pick a small CSV file (under 5 MB and 5,000 rows).
2. Check the preview and inferred column types.
3. Send it.

Expected: a success message, and the event flows through Quality Engine.
Check the pipeline detail or Overview for the new score.

Try a file over 5 MB or with an empty header. Expected: a clear error message.

---

## 6. Schema history

A pipeline needs two events to show a change. The first event is the baseline.

### 6.1 Send baseline and a changed schema

```bash
# Baseline
curl -s -X POST http://localhost:3001/api/v1/ingest \
  -H 'Content-Type: application/json' \
  -d '{"sourceId":"schema-check","sourceName":"Schema Check","sourceType":"database","eventType":"incremental","timestamp":"2026-12-22T10:01:00Z","data":{"schema":{"id":"integer","name":"string"},"records":[{"id":1,"name":"A"}],"recordCount":1}}'

# Change: add a field, remove a field, change a type
curl -s -X POST http://localhost:3001/api/v1/ingest \
  -H 'Content-Type: application/json' \
  -d '{"sourceId":"schema-check","sourceName":"Schema Check","sourceType":"database","eventType":"incremental","timestamp":"2026-12-22T10:02:00Z","data":{"schema":{"id":"number","new_field":"boolean","old_field":"string"},"records":[{"id":1.5,"new_field":true,"old_field":"x"}],"recordCount":1}}'
```

Wait 5 seconds.

### 6.2 Check the result

In MongoDB:

```bash
docker compose exec -T mongodb mongosh -u datasonar -p datasonar_secret \
  --authenticationDatabase admin --quiet datasonar \
  --eval 'db.schema_events.find({source_id:"schema-check"}).toPrettyString()'
```

Expected: three events with change types `TYPE_CHANGED` (`id` integer to number),
`ADDED` (`new_field`), and `REMOVED` (`old_field`).

Check the snapshot:

```bash
docker compose exec -T mongodb mongosh -u datasonar -p datasonar_secret \
  --authenticationDatabase admin --quiet datasonar \
  --eval 'db.schema_snapshots.findOne({source_id:"schema-check"})'
```

Expected: one snapshot for `schema-check`.

Then open the pipeline detail page for `schema-check`. Expected: the
**Schema evolution** card shows the changes (latest 5).

### 6.3 Edge cases

- Send an event with `records: []` and an empty schema. Expected: no change
  events are written.
- Send the same schema again. Expected: no new change events.
- Send an event without `schema`. Expected: the engine builds one from records.

Clean up the test data when you finish:

```bash
docker compose exec -T mongodb mongosh -u datasonar -p datasonar_secret \
  --authenticationDatabase admin --quiet datasonar \
  --eval 'db.schema_events.deleteMany({source_id:"schema-check"}); db.schema_snapshots.deleteMany({source_id:"schema-check"})'
```

---

## 7. Database connector

The connector runs inside the Ingestion container. So `localhost` means the
container, not your PC. To reach a database on your PC, use `host.docker.internal`.
To reach the project Postgres, use `host.docker.internal` as host too.

1. Log in as ADMIN or EDITOR.
2. Open **Pipelines -> New pipeline**. Choose source type `database`.
3. Fill in:
   - engine: `postgres`
   - host: `host.docker.internal`
   - port: `5432`
   - database: `datasonar`
   - user: `datasonar`
   - password: `datasonar_secret`
   - ssl: off
   - query: `SELECT id, email, role FROM users`
   - intervalSeconds: `0` (manual run)
   - maxRows: `500`
4. Click **Test connection**. Expected: success.
5. Save the pipeline. Set its status to `ACTIVE` if the form asks.
6. On the pipeline page, click **Run now**.

Expected: rows read is greater than 0, no error, and the last result shows.
Check the connector state row in Postgres:

```bash
docker compose exec -T postgres psql -U datasonar -d datasonar -c 'select * from connector_state;'
```

Expected: one row for your pipeline with the last run time and status.
Then check the pipeline detail: a quality score appears after the run.

Error cases to check:
- A query that is not `SELECT` or `WITH` (for example `DELETE FROM users`).
  Expected: refused.
- A wrong password. Expected: a clear connection error, and the pipeline state
  shows the error.
- Log in as VIEWER and try Test connection or Run now. Expected: 403.

API routes (use a Gateway login token as `Authorization: Bearer <TOKEN>`):

```bash
curl -s -X POST http://localhost:3100/api/v1/pipelines/connector/test \
  -H 'Content-Type: application/json' -H 'Authorization: Bearer <TOKEN>' \
  -d '{"engine":"postgres","host":"host.docker.internal","port":5432,"database":"datasonar","user":"datasonar","password":"datasonar_secret","query":"SELECT 1 AS ok"}'
```

Expected: success with a row count.

---

## 8. Alert rules and delivery log

### 8.1 Anomaly alert rules

1. Open **Alert rules** (`/settings/alerts`), top section.
2. Create a rule: source name `manual-test-1`, severity `HIGH`, channel `EMAIL`,
   destination `you@example.test`.
3. Click **Send test** on the rule.
4. Open Mailpit http://localhost:8025. Expected: the test email arrives.
5. Open **Delivery log** (`/settings/deliveries`). Expected: a `SENT` row.

Do it again with a SLACK or WEBHOOK channel and a bad URL.
Expected: a `FAILED` row with an error message after the retries
(default 3 tries), then the message moves to the dead letter queue.

Check the API log:

```bash
curl -s 'http://localhost:3100/api/v1/alert-deliveries?limit=10' \
  -H 'Authorization: Bearer <TOKEN>'
```

Expected: recent rows. Try filters `status=FAILED` and `channel=EMAIL`.

### 8.2 Metric alert rules

1. On the same Alert rules page, use the lower section **Alert rules on metrics**.
2. Create a rule:
   - pipeline name: `manual-test-1`
   - metric: `quality_score`
   - condition: `lt`
   - threshold: `101` (this always fires for a normal score)
   - window: `5` minutes
   - severity: `HIGH`
   - channel: `EMAIL`
   - destination: `you@example.test`
   - cooldown: `1`
3. Click **Send test**. Expected: a test email in Mailpit and a `SENT` row in
   Delivery log.
4. To trigger a real check now (do not wait 60 seconds), call evaluate:

```bash
curl -s -X POST http://localhost:8003/api/v1/metric-rules/evaluate \
  -H 'x-alert-service-token: datasonar-internal-alert-token'
```

Expected: JSON with how many rules were evaluated and fired. Then Mailpit gets
a new email and the Delivery log gets a new row.

5. Call evaluate again right away. Expected: the cooldown blocks a second send
   (no new email).
6. Check `no_events`: create a rule for a pipeline name that does not exist
   (for example `never-seen`), metric `no_events`, window `1`. Call evaluate.
   Expected: it fires.
7. Log in as VIEWER. Expected: you cannot create or change rules (403).

---

## 9. ML models

Open **ML models** (`/ml`).

- Expected: three model profiles with loaded state, baseline stats, history
  points, file sizes. They are trained on first start.
- Click **Retrain** on one model. Expected: status updates and the page shows
  the new model state.
- Check the API:

```bash
curl -s http://localhost:8002/api/v1/models
```

- Check the files exist in the Docker volume:

```bash
docker compose exec -T anomaly-detector ls -la /app/models
```

- As VIEWER, the Retrain button is hidden or returns 403.

---

## 10. Automated tests

Run the unit tests that match the CI workflow. Install dependencies first if
you have not:

```bash
cd services/gateway && npm ci && npm test && npm run build && cd ../..
cd services/ingestion && npm ci && npm test && npm run build && cd ../..
cd services/alert-service && npm ci && npm test && npm run build && cd ../..
cd services/dashboard-api && npm ci && npm test && npm run build && cd ../..
cd frontend && npm ci && npm test && npx tsc --noEmit && cd ..
cd services/quality-engine && pytest && cd ../..
cd services/anomaly-detector && pytest && cd ../..
```

Expected: every suite passes.

Browser end-to-end tests (Playwright) run against the live stack:

```bash
cd frontend && npm run test:e2e
```

This needs an account that exists on your PC. Set `E2E_EMAIL`, `E2E_PASSWORD`,
or `E2E_BASE_URL` to use another account or address. Set `PW_CHANNEL=msedge`
or `PW_CHANNEL=chrome` to use an installed browser instead of downloading one.

CI: open GitHub -> Actions.
- **CI** runs on every push to `main`.
- **Publish Images** runs on a `v*` tag or by hand.

Check that both runs pass.

---

## 11. Observability (optional)

Start the monitoring stack:

```bash
docker compose --profile observability up -d
```

Expected after 1-2 minutes: elasticsearch, logstash, kibana, vector, and
prometheus are `Up`.

1. Prometheus http://localhost:9090 -> **Status -> Targets**.
   Expected: gateway, dashboard-api, ingestion, alert-service, quality-engine,
   and anomaly-detector are `UP`.
2. Grafana http://localhost:3005, login `admin` / `datasonar_grafana`.
   Open **DataSonar Overview** and **DataSonar Services**.
   Expected: graphs show data after you send events and alerts.
3. Kibana http://localhost:5601 -> **Analytics -> Discover** -> pick
   **DataSonar logs**. Filter `service: datasonar-gateway`.
   Expected: log lines from the containers appear.

Note: ELK needs about 1.2 GB of RAM. On a small Docker VM, stop the app
stack before you start ELK.

Stop only the monitoring services:

```bash
docker compose --profile observability stop prometheus grafana elasticsearch logstash kibana vector kibana-setup
```

---

## 12. Packaging and downloads

### 12.1 Build the package

```powershell
powershell -ExecutionPolicy Bypass -File .\package-datasonar.ps1
powershell -ExecutionPolicy Bypass -File .\build-installer.ps1
```

Expected:
- `dist/DataSonar-Local.zip` and `dist/DataSonar-Setup-1.0.4.exe` are new.
- Copies are placed in `frontend/public/downloads/`.
- The build is unsigned unless `SIGN_CERT_PFX` and `SIGN_CERT_PASS` are set.

Note: the first `package-datasonar.ps1` run puts any existing installer in the
zip. That is why `build-installer.ps1` runs the package step again at the end.

### 12.2 Check the zip contents

```bash
unzip -l dist/DataSonar-Local.zip | grep -E 'README|READ-ME|docker-compose|schema_history|dbConnector|metricEvaluator'
unzip -l dist/DataSonar-Local.zip | grep -E '(^|/)\.env$'
```

Expected: the first command finds the docs, compose file, and new feature
files. The second command finds nothing. Never ship a public zip with `.env`.

### 12.3 Check the download links

Open http://localhost:3000 while the frontend container runs. The landing page
and sidebar show **Download local app** and **Windows installer (.exe)**.
The frontend mounts `./frontend/public/downloads` read-only, so a new build
appears without rebuilding the image.

### 12.4 Clean install test (use a second PC or a fresh VM)

1. On a PC with only Docker Desktop, run `DataSonar-Setup-1.0.4.exe`.
   Expected: SmartScreen shows a warning (unsigned build). Click
   **More info -> Run anyway**. The installer needs no admin rights.
2. Start DataSonar from the Start menu shortcut.
   Expected: the browser opens http://localhost:3000, and the stack builds and
   starts. The first start needs internet and takes a few minutes.
3. Register the first user. Expected: it becomes ADMIN and can sign in right
   away (no Mailpit step on the local stack). The new account does not use the
   seed script.
4. Register a second user. Expected: it is VIEWER.
   The gateway image has no seed tool. Demo accounts are optional; run the seed
   from the PC only if you want them:

```bash
cd services/gateway && npm ci
DATABASE_URL='postgresql://datasonar:datasonar_secret@localhost:5432/datasonar' npm run prisma:seed
cd ../..
```

   The seed makes `admin@datasonar.io` / `admin123!` (development only).
   Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` to choose another admin.

5. Create a pipeline, send data, check the score, schema history, and alerts.
6. Stop with the Stop shortcut. Start again.
   Expected: data is kept in the Docker volumes.

A fresh install needs internet for image pulls and builds. Docker images are
also published on GitHub Container Registry (step 13).

---

## 13. Published images (GHCR)

1. Push a tag or run **Actions -> Publish Images -> Run workflow**.
2. Wait for all seven images to pass: gateway, ingestion, dashboard-api,
   alert-service, quality-engine, anomaly-detector, frontend.
3. Pull and run from the registry:

```bash
docker compose -f docker-compose.yml -f docker-compose.registry.yml pull
docker compose -f docker-compose.yml -f docker-compose.registry.yml up -d --no-build
```

Expected: the stack starts without local builds.

The workflow pushes `:latest` and `:sha-<commit>`.
Check package visibility in GitHub: new packages are private by default.
Make them public if other people should pull without `docker login ghcr.io`.

---

## 14. Kubernetes, Helm and Terraform (static checks only)

```bash
kubectl kustomize infra/k8s/overlays/dev > /dev/null
kubectl kustomize infra/k8s/overlays/staging > /dev/null
kubectl kustomize infra/k8s/overlays/prod > /dev/null
helm lint infra/helm/datasonar
helm template datasonar infra/helm/datasonar > /dev/null
cd infra/terraform && terraform init -backend=false && terraform validate && cd ../..
```

Expected: all commands pass. A live cluster deploy has not been tested locally.

---

## 15. Final result checklist

- [ ] All containers up and all health endpoints return 200
- [ ] Sign up works; local first account is ADMIN and signs in at once
- [ ] VIEWER cannot write; EDITOR and ADMIN can
- [ ] Admin pages Users and Audit log work
- [ ] Forgot password and reset work
- [ ] API key create, rotate, revoke work
- [ ] Ingest event, quality score, and dashboard pages work
- [ ] CSV upload works and limits show clear errors
- [ ] Schema history shows added, removed, type-changed events
- [ ] Database connector test, run now, and state table work
- [ ] Email alert test and Delivery log work
- [ ] Metric rule test, evaluate, cooldown, and no-events work
- [ ] ML models page lists models and retrain works
- [ ] Unit tests, Playwright tests, CI, and Publish Images pass
- [ ] Prometheus targets UP, Grafana dashboards, Kibana logs
- [ ] Zip has no `.env` and has current code; installer builds
- [ ] Clean-PC install works (needs a second PC)
- [ ] Registry images pull and run

## 16. Known limits on a fresh install

- The first sign-up is the admin. Later sign-ups start as VIEWER.
- Email verification is off on the local stack, so any email works. On a real
  server set `EMAIL_VERIFICATION_REQUIRED=true` and mail goes to Mailpit or SMTP.
- The installer is unsigned, so SmartScreen warns.
- macOS and Linux start scripts are not tested on real machines.
- For a database on your PC, use `host.docker.internal`, not `localhost`.
- Schema history needs two events: the first one is the baseline.
- Metric rules run every 60 seconds unless you call evaluate.

## 17. New features in v1.0.4

1. **Email change verify:** with `EMAIL_VERIFICATION_REQUIRED=true`, change your
   email on the Account page. Expected: a verify link goes to the new email and
   the old link stops working. Locally the email changes at once.
2. **Role refresh:** change a user role as admin. Expected: the gateway accepts
   the new role at once on the next request, and the UI updates after focus or
   within 1 minute.
3. **Upload history:** send a CSV on `/upload`. Expected: **Recent uploads**
   lists the last 10 sends from this browser.
4. **Alert resend:** fail an alert (for example a wrong Slack URL), then click
   **Resend** in `/settings/deliveries`. Expected: a new attempt row appears and
   the attempt number shows the retry count.
5. **Connector schedule:** open a database pipeline. Expected: the connector
   panel shows the schedule (every N min, manual only, or paused) next to the
   last run time and rows read.
6. **CSV export:** use **Export CSV** on `/pipelines` and `/anomalies`, and
   **Export report** on a pipeline page. Expected: a CSV file downloads.
7. **Share link:** as EDITOR or ADMIN click **Share view** on `/overview`. Open
   the link in a private window. Expected: a read-only overview with no login.
   An expired or bad token shows a clear error.
8. **Reset data:** run `Reset-DataSonar.cmd` on Windows. Expected: it asks first,
   then deletes Docker volumes. A fresh start has no accounts.
9. **Version:** installer and package show `1.0.4` in the file names.
10. **Docs:** README is short and links to `docs/SETUP.md`, `docs/ACCOUNTS.md`,
    `docs/ALERTS.md`, `docs/CONNECTORS.md`, and `docs/MONITORING.md`.
11. **ELK note:** `docs/MONITORING.md` says ELK needs about 1.2 GB RAM and is
    off by default.
