import { Router, Request, Response } from 'express';
import { config } from '../config';
import { logger } from '../utils/logger';

const router = Router();

type RequestWithUser = Request & { user?: { role?: string } };

function upstreamUrl(path: string): string {
  return `${config.services.anomalyDetector.replace(/\/+$/, '')}${path}`;
}

async function readJson(response: { json: () => Promise<unknown> }): Promise<any> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

router.get('/', async (_req: Request, res: Response) => {
  try {
    const upstream = await fetch(upstreamUrl('/api/v1/models'), {
      signal: AbortSignal.timeout(8000),
    });
    const body = await readJson(upstream);
    if (!upstream.ok || !body?.data?.models) {
      res.status(502).json({ error: body?.detail || 'Model service returned an error' });
      return;
    }
    res.json({ models: body.data.models });
  } catch (err) {
    logger.error('Failed to list ML models', { error: (err as Error).message });
    res.status(502).json({ error: 'Model service is unavailable' });
  }
});

router.post('/:sourceId/retrain', async (req: Request, res: Response) => {
  const user = (req as RequestWithUser).user;
  if (!user || !['ADMIN', 'EDITOR'].includes(user.role ?? '')) {
    res.status(403).json({ error: 'Retraining a model needs the editor or admin role' });
    return;
  }

  const rawId = req.params.sourceId;
  const sourceId = Array.isArray(rawId) ? rawId[0] : rawId;

  try {
    const upstream = await fetch(
      upstreamUrl(`/api/v1/models/${encodeURIComponent(sourceId)}/retrain`),
      { method: 'POST', signal: AbortSignal.timeout(60000) }
    );
    const body = await readJson(upstream);
    if (!upstream.ok) {
      const status = upstream.status === 404 ? 404 : upstream.status === 400 ? 400 : 502;
      res.status(status).json({ error: body?.detail || 'Could not retrain the model' });
      return;
    }
    res.json({ message: body?.message || 'Model retrained', model: body?.data?.model ?? null });
  } catch (err) {
    logger.error('Failed to retrain ML model', {
      sourceId,
      error: (err as Error).message,
    });
    res.status(502).json({ error: 'Model service is unavailable' });
  }
});

export default router;
