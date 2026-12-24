# Alert rules and delivery log

Alert rules saved on the Alert rules page are read by the alert service from
Postgres. There are two kinds of rule: anomaly rules and metric rules. Both use
the same channel fields.

## Channels

The rule destination is used for each channel:

- `EMAIL` sends through the SMTP server in `SMTP_CONN_STRING`. When the
  destination is empty, the alert goes only to the account email of the user
  who owns the rule. When the destination is set, it goes to those addresses
  (one or more, separated by commas). The alert service reads the owner email
  from the `users` table each time an alert is sent. For real email, set
  `ALERT_SMTP_CONN_STRING` in `.env` (for example
  `smtps://you@gmail.com:app-password@smtp.gmail.com:465`) and
  `ALERT_SMTP_FROM`. Without it, the compose default is Mailpit, so test emails
  appear at http://localhost:8025.
- `SLACK` posts a Block Kit message to the rule destination, which must be a
  Slack incoming webhook URL (`https://hooks.slack.com/services/...`). To get
  one, open https://api.slack.com/apps, create an app, turn on **Incoming
  Webhooks**, add a webhook to your channel, and paste the URL in the rule. The
  rule form shows this link when you pick `SLACK`. `SLACK_WEBHOOK_URL` in the
  environment is an optional fallback for rules with an empty destination.
- `WEBHOOK` posts the alert JSON to the rule destination URL with the
  `X-DataSonar-Event: alert` header.

The channel and destination fields are one shared form component
(`frontend/src/components/alerts/AlertChannelFields.tsx`) used by both the
anomaly rule form and the metric rule form.

## Anomaly rules

The Alert rules page (`/settings/alerts`) creates rules with name, channel,
destination, severities, source filter, and cooldown. Each rule has a **Send
test** button. It sends one sample alert to the rule destination, skips filters
and the cooldown, and records the result in the Delivery log.

## Metric Alert Rules

The same page has a second section, **Alert rules on metrics**. A metric rule
watches one pipeline value and sends an alert to its own channel and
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

## Delivery log

Each delivery attempt is stored in the `alert_deliveries` table in Postgres.
The Delivery log page (`/settings/deliveries`) lists recent attempts with
status `SENT`, `FAILED`, or `SUPPRESSED` and the error for failed sends. The
page refreshes every 15 seconds and has status and channel filters.

- Each row shows the attempt number for the same alert and rule. Failed sends
  retry with a growing delay (`ALERT_MAX_RETRIES`, default 3) and then move to
  the RabbitMQ dead letter queue.
- A failed or suppressed row has a **Resend** button (EDITOR or ADMIN). It
  sends the same alert again to the same destination and records a new row.
  A sent row cannot be resent.
- Old delivery rows are deleted after `DELIVERY_RETENTION_DAYS` (default 30).
- API: the Gateway exposes
  `GET /api/v1/alert-deliveries?limit=50&offset=0&status=FAILED&channel=SLACK`
  and `POST /api/v1/alert-deliveries/:id/resend` for this log.
