import { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { logger } from '../utils/logger';

/**
 * Require a valid DataSonar API key when INGESTION_REQUIRE_API_KEY is true.
 * The key is checked by the gateway, which owns the API key table.
 */
export async function requireApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!config.auth.requireApiKey) {
    next();
    return;
  }

  const rawKey = req.headers['x-api-key'];
  if (!rawKey || typeof rawKey !== 'string') {
    res.status(401).json({
      status: 'error',
      message: 'Authentication required. Provide X-Api-Key.',
    });
    return;
  }

  try {
    const response = await fetch(`${config.auth.gatewayUrl}/api/v1/auth/api-keys/verify`, {
      method: 'POST',
      headers: {
        'x-api-key': rawKey,
        'x-internal-token': config.auth.internalToken,
      },
      signal: AbortSignal.timeout(3000),
    });

    if (response.status === 403) {
      logger.error('Ingestion API key check failed: internal token rejected by gateway');
      res.status(500).json({ status: 'error', message: 'Ingestion authentication is misconfigured' });
      return;
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      res.status(401).json({
        status: 'error',
        message: body.message || 'Invalid API key',
      });
      return;
    }

    const body = (await response.json()) as { valid?: boolean };
    if (!body.valid) {
      res.status(401).json({ status: 'error', message: 'Invalid API key' });
      return;
    }

    next();
  } catch (error) {
    logger.error('API key verification request failed', { error });
    res.status(503).json({
      status: 'error',
      message: 'Authentication service is not reachable',
    });
  }
}
