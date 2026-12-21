#!/usr/bin/env bash
# Stop the DataSonar local stack on macOS or Linux.
set -euo pipefail
cd "$(dirname "$0")"

echo "[DataSonar] Stopping Docker services..."
docker compose down --remove-orphans
echo "[DataSonar] Stopped."
