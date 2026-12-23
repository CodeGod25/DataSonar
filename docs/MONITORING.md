# Observability stack

Prometheus, Grafana, Elasticsearch, Logstash, Kibana, Vector, and the
`kibana-setup` helper run under the optional `observability` profile. All six
application services expose Prometheus metrics at `/metrics`, including the
Anomaly Detector on port 8002. The profile is off by default. Start it only
when you need metrics or log search.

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
- To stop only the monitoring services, use:
  `docker compose --profile observability stop prometheus grafana elasticsearch logstash kibana vector kibana-setup`.
  A plain `docker compose stop` stops the whole project.

## Memory note

Elasticsearch, Logstash, and Kibana need about 1.2 GB of memory together. On a
small Docker VM (2 GB), stop the app stack before you start ELK, or run ELK on a
larger machine. Prometheus and Grafana are much lighter.
