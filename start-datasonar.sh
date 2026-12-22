#!/usr/bin/env bash
# Start the DataSonar local stack on macOS or Linux.
set -euo pipefail
cd "$(dirname "$0")"

SERVICES="postgres mongodb redis zookeeper kafka kafka-ui rabbitmq dashboard-api ingestion quality-engine gateway anomaly-detector alert-service frontend mailpit"

wait_kafka_healthy() {
  local max_attempts="${1:-30}" status health
  for ((attempt = 1; attempt <= max_attempts; attempt++)); do
    status=$(docker inspect -f '{{.State.Status}}' datasonar-kafka 2>/dev/null || true)
    health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' datasonar-kafka 2>/dev/null || true)
    if [[ "$status" == "running" && "$health" == "healthy" ]]; then
      return 0
    fi
    if [[ "$status" == "exited" ]]; then
      return 1
    fi
    sleep 2
  done
  return 1
}

kafka_metadata_error() {
  docker logs datasonar-kafka --tail 200 2>&1 | grep -Eq 'InconsistentClusterIdException|NodeExistsException|KeeperErrorCode = NodeExists'
}

repair_kafka_metadata() {
  docker compose rm -sf kafka kafka-ui zookeeper >/dev/null
  local volume
  for volume in $(docker volume ls -q | grep -E 'kafka-data|zookeeper-data|zookeeper-log' || true); do
    docker volume rm "$volume" >/dev/null
  done
  docker compose up -d zookeeper kafka kafka-ui >/dev/null
}

wait_http_health() {
  local url="$1" name="$2" max_attempts=20
  for ((attempt = 1; attempt <= max_attempts; attempt++)); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "[DataSonar] $name status: healthy"
      return 0
    fi
    sleep 2
  done
  echo "[DataSonar] $name health check failed after $max_attempts attempts." >&2
  return 1
}

echo "[DataSonar] Starting services..."
docker compose up -d $SERVICES

echo "[DataSonar] Checking Kafka health..."
if ! wait_kafka_healthy 30; then
  if kafka_metadata_error; then
    echo "[DataSonar] Kafka stale metadata detected. Running self-heal..."
    repair_kafka_metadata
    if ! wait_kafka_healthy 30; then
      echo "Kafka self-heal ran, but Kafka is still not healthy. Check: docker logs datasonar-kafka --tail 200" >&2
      exit 1
    fi
    docker compose up -d $SERVICES
  else
    echo "Kafka failed to start. Check: docker logs datasonar-kafka --tail 200" >&2
    exit 1
  fi
fi
echo "[DataSonar] Kafka status: healthy"

wait_http_health "http://localhost:4001/health" "dashboard-api"
wait_http_health "http://localhost:3001/health" "ingestion service"
wait_http_health "http://localhost:3100/health" "gateway service"

echo "[DataSonar] Opening browser at http://localhost:3000"
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:3000" >/dev/null 2>&1 || true
elif command -v open >/dev/null 2>&1; then
  open "http://localhost:3000" >/dev/null 2>&1 || true
else
  echo "[DataSonar] Open http://localhost:3000 in your browser."
fi

echo "[DataSonar] Ready. Run ./stop-datasonar.sh to stop services."
