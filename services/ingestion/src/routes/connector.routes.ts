import { Router, Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { DbConnectorService } from '../services/dbConnector.service';

function requireInternalToken(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers['x-internal-token'];
  if (!token || token !== config.auth.internalToken) {
    res.status(401).json({ status: 'error', message: 'Unauthorized' });
    return;
  }
  next();
}

export function createConnectorRouter(connector: DbConnectorService): Router {
  const router = Router();
  router.use(requireInternalToken);

  /**
   * POST /api/v1/connectors/test
   * Test connection details from the request body (nothing is saved).
   */
  router.post('/test', async (req: Request, res: Response) => {
    const result = await connector.testConnection(req.body);
    if (!result.ok) {
      // Config mistakes are 400; connection or query errors are 422.
      const isConfigError =
        typeof result.error === 'string' &&
        (result.error.startsWith('Connector ') || result.error.startsWith('Run interval') || result.error.startsWith('Max rows'));
      res.status(isConfigError ? 400 : 422).json({
        status: 'error',
        message: result.error || 'Connection test failed',
      });
      return;
    }
    res.status(200).json({
      status: 'success',
      message: `Connection OK. Query returned ${result.columns?.length ?? 0} columns.`,
      data: { columns: result.columns ?? [], sampleRows: result.sampleRows ?? 0 },
    });
  });

  /**
   * POST /api/v1/connectors/:pipelineId/run
   * Run a database connector now.
   */
  router.post('/:pipelineId/run', async (req: Request, res: Response) => {
    const pipelineId = String(req.params.pipelineId ?? '');
    const result = await connector.runConnector(pipelineId);
    if (result.ok) {
      res.status(200).json({
        status: 'success',
        data: {
          eventId: result.eventId,
          rows: result.rows,
          sampleRows: result.sampleRows,
          durationMs: result.durationMs,
        },
      });
      return;
    }
    if (result.notFound) {
      res.status(404).json({ status: 'error', message: result.error || 'Pipeline not found' });
      return;
    }
    res.status(422).json({ status: 'error', message: result.error || 'Connector run failed' });
  });

  /**
   * GET /api/v1/connectors/:pipelineId/status
   * Pipeline details and last run state.
   */
  router.get('/:pipelineId/status', async (req: Request, res: Response) => {
    const pipelineId = String(req.params.pipelineId ?? '');
    try {
      const { pipeline, state } = await connector.getStatus(pipelineId);
      if (!pipeline) {
        res.status(404).json({ status: 'error', message: 'Database pipeline not found' });
        return;
      }
      res.status(200).json({
        status: 'success',
        data: {
          pipelineId: pipeline.id,
          pipeline: pipeline.name,
          status: pipeline.status,
          state,
        },
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        message: error instanceof Error ? error.message : 'Could not load connector status',
      });
    }
  });

  return router;
}
