from __future__ import annotations

from datetime import datetime, timezone

import pytest

from app import worker
from app.services.outlier_detection import QualityOutlierDetector
from app.services.time_series import TimeSeriesAnomalyDetector
from app.worker import process_message


class AlwaysAnomalyTimeSeries(TimeSeriesAnomalyDetector):
    def detect(self, source_id: str, timestamp: datetime, record_count: int):
        return True, 0.9


class NeverAnomalyQuality(QualityOutlierDetector):
    def detect(self, source_id: str, overall_score: float):
        return False, 0.1


def _sample_payload() -> dict:
    return {
        "eventId": "evt-1",
        "sourceId": "source-a",
        "pipelineId": "pipeline-1",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "metadata": {
            "recordCount": 100,
            "schemaChanged": False,
        },
        "quality": {
            "overallScore": 0.92,
        },
    }


@pytest.mark.asyncio
async def test_processor_publishes_alert_when_anomaly_detected(monkeypatch):
    saved = []
    published = []

    monkeypatch.setattr(
        worker.anomaly_store,
        "save_anomaly",
        lambda alert, strength: saved.append((alert, strength)),
    )

    async def fake_publish(payload: dict) -> None:
        published.append(payload)

    monkeypatch.setattr(worker.rabbitmq_producer, "publish", fake_publish)

    await process_message(
        _sample_payload(),
        NeverAnomalyQuality(),
        AlwaysAnomalyTimeSeries(),
    )

    assert len(published) == 1
    assert published[0]["source_id"] == "source-a"
    assert "volume_anomaly" in published[0]["anomaly_types"]
    assert len(saved) == 1


@pytest.mark.asyncio
async def test_processor_skips_alert_when_no_anomaly(monkeypatch):
    published = []

    monkeypatch.setattr(worker.anomaly_store, "save_anomaly", lambda alert, strength: None)

    async def fake_publish(payload: dict) -> None:
        published.append(payload)

    monkeypatch.setattr(worker.rabbitmq_producer, "publish", fake_publish)

    await process_message(
        _sample_payload(),
        NeverAnomalyQuality(),
        TimeSeriesAnomalyDetector(),
    )

    assert published == []
