"""MongoDB persistence for detected anomalies and their alerts."""

from __future__ import annotations

import logging
from datetime import timezone

from pymongo import MongoClient

from app.core.config import get_settings

logger = logging.getLogger("datasonar.anomaly-store")


class AnomalyStore:
    """Stores anomalies and alerts in the dashboard MongoDB collections."""

    def __init__(self) -> None:
        self.settings = get_settings()
        self._client: MongoClient | None = None
        self._db = None

    def connect(self) -> None:
        if self._client is not None:
            return

        client = MongoClient(
            self.settings.MONGODB_URI,
            serverSelectionTimeoutMS=5000,
        )
        client.admin.command("ping")
        self._client = client
        self._db = client[self.settings.MONGODB_DB_NAME]
        logger.info("MongoDB connected for anomaly persistence")

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None
            self._db = None

    def save_anomaly(self, alert, strength: float) -> None:
        if self._db is None:
            raise RuntimeError("MongoDB is not connected")

        detected_at = (
            alert.detected_at.astimezone(timezone.utc)
            .isoformat()
            .replace("+00:00", "Z")
        )
        anomaly_type = ", ".join(alert.anomaly_types)

        self._db.anomalies.insert_one(
            {
                "sourceId": alert.source_id,
                "eventId": alert.event_id,
                "anomalyType": anomaly_type,
                "anomalyTypes": list(alert.anomaly_types),
                "severity": round(float(strength), 4),
                "detectedAt": detected_at,
                "qualityScore": alert.quality_score,
                "recordCount": alert.record_count,
                "summary": alert.summary,
            }
        )

        self._db.alerts.insert_one(
            {
                "sourceId": alert.source_id,
                "pipelineId": alert.pipeline_id,
                "severity": alert.severity,
                "message": alert.summary,
                "status": "active",
                "anomalyType": anomaly_type,
                "eventId": alert.event_id,
                "createdAt": detected_at,
                "timestamp": detected_at,
            }
        )

        logger.warning(
            "Anomaly saved for source=%s types=%s",
            alert.source_id,
            anomaly_type,
        )


anomaly_store = AnomalyStore()
