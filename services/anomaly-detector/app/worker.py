"""Kafka-to-ML-to-RabbitMQ streaming worker for DataSonar."""

import asyncio
import logging
from datetime import datetime, timezone

import uvicorn

from app.api import RuntimeState, create_app
from app.core.config import get_settings
from app.infra.kafka_consumer import kafka_consumer_client
from app.infra.mongo_store import anomaly_store
from app.infra.rabbitmq_producer import rabbitmq_producer
from app.schemas.alerts import AnomalyAlert
from app.services.local_storage import LocalModelStorage
from app.services.model_manager import ModelManager
from app.services.outlier_detection import QualityOutlierDetector
from app.services.time_series import TimeSeriesAnomalyDetector

logging.basicConfig(
    level=get_settings().LOG_LEVEL,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("datasonar.anomaly-worker")


async def process_message(
    payload: dict,
    quality_detector: QualityOutlierDetector,
    time_detector: TimeSeriesAnomalyDetector,
    runtime: RuntimeState | None = None,
) -> None:
    """Run existing detectors against one quality-score event."""
    if runtime is not None:
        runtime.events_processed += 1

    source_id = str(payload.get("sourceId") or "")
    if not source_id:
        logger.warning("Ignoring quality event without sourceId")
        return

    quality = payload.get("quality") or {}
    metadata = payload.get("metadata") or {}

    score = float(quality["overallScore"])
    record_count = int(metadata.get("recordCount", 0))

    timestamp_value = payload.get("timestamp")
    if timestamp_value:
        timestamp = datetime.fromisoformat(
            str(timestamp_value).replace("Z", "+00:00")
        )
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)
    else:
        timestamp = datetime.now(timezone.utc)

    quality_anomaly, quality_strength = quality_detector.detect(
        source_id, score
    )
    volume_anomaly, volume_strength = time_detector.detect(
        source_id, timestamp, record_count
    )

    anomaly_types = []
    strengths = []

    if quality_anomaly:
        anomaly_types.append("quality_degradation")
        strengths.append(quality_strength)

    if volume_anomaly:
        anomaly_types.append("volume_anomaly")
        strengths.append(volume_strength)

    logger.info(
        "Processed source=%s score=%.3f quality_anomaly=%s volume_anomaly=%s",
        source_id,
        score,
        quality_anomaly,
        volume_anomaly,
    )

    if not anomaly_types:
        return

    strength = max(strengths, default=0.0)
    settings = get_settings()

    alert = AnomalyAlert(
        event_id=str(payload.get("eventId") or ""),
        source_id=source_id,
        pipeline_id=str(payload.get("pipelineId") or source_id),
        detected_at=datetime.now(timezone.utc),
        anomaly_types=anomaly_types,
        severity="high" if strength >= 0.8 else "medium",
        summary=(
            f"Detected {', '.join(anomaly_types)} for source "
            f"{source_id}; quality score={score:.3f}, "
            f"records={record_count}."
        ),
        quality_score=score,
        record_count=record_count,
    )

    try:
        anomaly_store.save_anomaly(alert, strength)
    except Exception:
        logger.exception("Failed to save anomaly to MongoDB for source=%s", source_id)

    await rabbitmq_producer.publish(alert.model_dump(mode="json"))
    if runtime is not None:
        runtime.alerts_published += 1
    logger.warning(
        "Anomaly alert published for source=%s types=%s",
        source_id,
        anomaly_types,
    )


async def start_api_server(api_app) -> tuple[uvicorn.Server, asyncio.Task]:
    """Serve the health, metrics, and model routes in the event loop."""
    settings = get_settings()
    config = uvicorn.Config(
        api_app,
        host="0.0.0.0",
        port=settings.SERVICE_PORT,
        log_level="warning",
    )
    server = uvicorn.Server(config)
    task = asyncio.create_task(server.serve())
    logger.info("HTTP API listening on port %s", settings.SERVICE_PORT)
    return server, task


async def run() -> None:
    """Initialize existing models and consume quality scores."""
    storage = LocalModelStorage()
    quality_detector = QualityOutlierDetector()
    time_detector = TimeSeriesAnomalyDetector()

    manager = ModelManager(storage, quality_detector, time_detector)
    manager.initialize()

    logger.info("Loaded persisted anomaly models")

    # First start on a fresh volume: train the baseline profiles so detection
    # and the ML models page have data right away.
    if not manager.list_models():
        logger.info("No saved models found; pre-training baseline profiles")
        try:
            manager.pretrain()
            logger.info("Pre-trained baseline anomaly models")
        except Exception:
            logger.exception("Pre-training anomaly models failed")

    runtime = RuntimeState(manager)
    api_app = create_app(manager, runtime)
    api_server, api_task = await start_api_server(api_app)

    try:
        anomaly_store.connect()
        await rabbitmq_producer.connect()
        await kafka_consumer_client.start()
        logger.info("Streaming worker started")

        while True:
            payload = await kafka_consumer_client.get_message(timeout_ms=1000)
            if payload is None:
                continue

            try:
                await process_message(
                    payload,
                    quality_detector,
                    time_detector,
                    runtime,
                )
            except Exception:
                logger.exception("Failed to process quality-score event")

    finally:
        api_server.should_exit = True
        await api_task
        await kafka_consumer_client.stop()
        await rabbitmq_producer.close()
        anomaly_store.close()


if __name__ == "__main__":
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        logger.info("Streaming worker stopped")
