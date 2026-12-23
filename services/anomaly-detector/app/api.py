"""HTTP API for the anomaly detector: health, metrics, and model management."""

from __future__ import annotations

import asyncio
import time

from fastapi import FastAPI, HTTPException, Response

from app.core.config import get_settings
from app.services.model_manager import ModelManager


class RuntimeState:
    """Counters and start time shown on the /metrics endpoint."""

    def __init__(self, manager: ModelManager) -> None:
        self.manager = manager
        self.started_at = time.time()
        self.requests = 0
        self.events_processed = 0
        self.alerts_published = 0


def create_app(manager: ModelManager, runtime: RuntimeState | None = None) -> FastAPI:
    state = runtime or RuntimeState(manager)
    app = FastAPI(
        title="DataSonar Anomaly Detector",
        version="1.0.4",
        docs_url="/api/docs",
        redoc_url=None,
    )

    @app.middleware("http")
    async def count_requests(request, call_next):
        response = await call_next(request)
        state.requests += 1
        return response

    @app.get("/health")
    async def health():
        return {
            "status": "ok",
            "service": get_settings().SERVICE_NAME,
            "uptime": round(time.time() - state.started_at, 3),
        }

    @app.get("/metrics", include_in_schema=False)
    async def metrics():
        service = "datasonar-anomaly-detector"
        uptime = time.time() - state.started_at
        lines = [
            "# HELP process_uptime_seconds Process uptime in seconds",
            "# TYPE process_uptime_seconds gauge",
            f'process_uptime_seconds{{service="{service}"}} {uptime:.3f}',
            "# HELP http_requests_total Total HTTP requests",
            "# TYPE http_requests_total counter",
            f'http_requests_total{{service="{service}"}} {state.requests}',
            "# HELP anomaly_events_processed_total Quality events processed",
            "# TYPE anomaly_events_processed_total counter",
            f'anomaly_events_processed_total{{service="{service}"}} {state.events_processed}',
            "# HELP anomaly_alerts_published_total Alerts published to RabbitMQ",
            "# TYPE anomaly_alerts_published_total counter",
            f'anomaly_alerts_published_total{{service="{service}"}} {state.alerts_published}',
        ]
        return Response(
            content="\n".join(lines) + "\n",
            media_type="text/plain; version=0.0.4; charset=utf-8",
        )

    @app.get("/api/v1/models")
    async def list_models():
        return {"status": "success", "data": {"models": state.manager.list_models()}}

    @app.post("/api/v1/models/{source_id}/retrain")
    async def retrain_model(source_id: str):
        known = {model["sourceId"] for model in state.manager.list_models()}
        if source_id not in known:
            raise HTTPException(status_code=404, detail=f"Model '{source_id}' not found")

        try:
            baseline = await asyncio.to_thread(state.manager.retrain_source, source_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        except Exception as exc:  # noqa: BLE001 - report the failure to the caller
            raise HTTPException(status_code=500, detail=f"Retrain failed: {exc}")

        model = next(
            (item for item in state.manager.list_models() if item["sourceId"] == source_id),
            None,
        )
        return {
            "status": "success",
            "message": f"Model '{source_id}' retrained",
            "data": {"model": model, "baseline": baseline},
        }

    return app
