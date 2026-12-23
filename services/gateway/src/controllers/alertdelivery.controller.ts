import { Request, Response } from 'express';
import { config } from '../config';
import { logger } from '../utils/logger';

export class AlertDeliveryController {
  /**
   * GET /api/v1/alert-deliveries
   * Proxies to the alert service delivery log.
   */
  async list(req: Request, res: Response): Promise<void> {
    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(200, Math.max(1, Math.round(rawLimit)))
      : 50;
    const rawOffset = Number(req.query.offset ?? 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.round(rawOffset)) : 0;

    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    const channel = typeof req.query.channel === 'string' ? req.query.channel.toUpperCase() : '';
    if (['SENT', 'FAILED', 'SUPPRESSED'].includes(status)) {
      params.set('status', status);
    }
    if (['EMAIL', 'SLACK', 'WEBHOOK'].includes(channel)) {
      params.set('channel', channel);
    }

    try {
      const headers: Record<string, string> = {};
      if (config.internal.alertServiceToken) {
        headers['x-alert-service-token'] = config.internal.alertServiceToken;
      }

      const response = await fetch(
        `${config.services.alertService}/api/v1/deliveries?${params.toString()}`,
        { headers, signal: AbortSignal.timeout(5000) }
      );

      if (!response.ok) {
        logger.error('Alert service delivery log failed', { status: response.status });
        res.status(502).json({
          status: 'error',
          message: 'Alert service could not load delivery log',
        });
        return;
      }

      const body = (await response.json()) as {
        data?: { deliveries?: unknown[]; total?: number };
      };

      res.status(200).json({
        status: 'success',
        data: { deliveries: body.data?.deliveries ?? [], total: body.data?.total ?? 0 },
      });
    } catch (error) {
      logger.error('Failed to fetch alert deliveries', { error });
      res.status(502).json({
        status: 'error',
        message: 'Alert service is not reachable',
      });
    }
  }

  /**
   * POST /api/v1/alert-deliveries/:id/resend
   * Send one failed delivery again through the same rule and destination.
   */
  async resend(req: Request, res: Response): Promise<void> {
    const id = String(req.params.id ?? '');
    if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
      res.status(400).json({ status: 'error', message: 'Invalid delivery id' });
      return;
    }

    try {
      const headers: Record<string, string> = {};
      if (config.internal.alertServiceToken) {
        headers['x-alert-service-token'] = config.internal.alertServiceToken;
      }

      const response = await fetch(
        `${config.services.alertService}/api/v1/deliveries/${encodeURIComponent(id)}/resend`,
        {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(15000),
        }
      );
      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!response.ok) {
        res.status(response.status === 404 || response.status === 400 ? response.status : 502).json({
          status: 'error',
          message: body.message || 'Could not resend the alert',
        });
        return;
      }

      res.status(200).json({
        status: 'success',
        message: body.message || 'Alert resent',
        data: body.data ?? {},
      });
    } catch (error) {
      logger.error('Failed to resend alert delivery', { error, id });
      res.status(502).json({ status: 'error', message: 'Alert service is not reachable' });
    }
  }
}
