"""
DataSonar Quality Engine — FastAPI entrypoint.

Lifecycle:
  - Startup: Connect MongoDB, start Kafka consumer background task
  - Shutdown: Stop Kafka consumer, disconnect MongoDB
"""
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import get_settings
from app.core.logger import configure_logging, get_logger
from app.services.kafka_consumer import kafka_consumer
from app.services.mongodb_service import mongodb_service

configure_logging()
logger = get_logger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage startup and shutdown of background services."""
    logger.info(
        "Starting Quality Engine",
        service=settings.service_name,
        environment=settings.environment,
    )

    # Connect MongoDB
    await mongodb_service.connect()

    # Start Kafka consumer (non-blocking background task)
    await kafka_consumer.start()

    yield  # App is running

    # Graceful shutdown
    logger.info("Shutting down Quality Engine")
    await kafka_consumer.stop()
    await mongodb_service.disconnect()


app = FastAPI(
    title="DataSonar Quality Engine",
    description=(
        "Real-time data quality scoring across 6 dimensions: "
        "completeness, accuracy, consistency, timeliness, validity, uniqueness."
    ),
    version="1.0.4",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)

# ─────────────────────────────────────────────
# Prometheus metrics
# ─────────────────────────────────────────────

_metrics_state = {"started_at": time.time(), "requests": 0}


@app.middleware("http")
async def count_requests(request, call_next):
    response = await call_next(request)
    _metrics_state["requests"] += 1
    return response


@app.get("/metrics", include_in_schema=False)
async def metrics():
    """Prometheus text exposition format."""
    service = "datasonar-quality-engine"
    uptime = time.time() - _metrics_state["started_at"]
    lines = [
        "# HELP process_uptime_seconds Process uptime in seconds",
        "# TYPE process_uptime_seconds gauge",
        f'process_uptime_seconds{{service="{service}"}} {uptime:.3f}',
        "# HELP http_requests_total Total HTTP requests",
        "# TYPE http_requests_total counter",
        f'http_requests_total{{service="{service}"}} {_metrics_state["requests"]}',
        "# HELP quality_engine_kafka_consumer_running Kafka consumer running flag",
        "# TYPE quality_engine_kafka_consumer_running gauge",
        f'quality_engine_kafka_consumer_running{{service="{service}"}} {1 if kafka_consumer.is_running else 0}',
    ]
    return Response(content="\n".join(lines) + "\n", media_type="text/plain; version=0.0.4; charset=utf-8")
