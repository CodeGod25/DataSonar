import { Router } from 'express';
import { DemoTelemetryService } from '../services/demoTelemetry.service';
import { logger } from '../utils/logger';

/**
 * DLQ inspection router.
 * Lists rejected events saved by the ingestion service.
 */
export function createDlqRouter(telemetry: DemoTelemetryService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    try {
      const requested = Number.parseInt(String(req.query.limit ?? '50'), 10);
      const limit = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 200) : 50;
      const events = await telemetry.listRejectedEvents(limit);
      res.json({
        status: 'success',
        data: { events, total: events.length },
      });
    } catch (error) {
      logger.error('Failed to list dead letter events', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to fetch dead letter queue',
      });
    }
  });

  return router;
}
