import { Request, Response } from 'express';
import { PrismaClient, AlertChannel, AlertSeverity } from '../generated/prisma/client';
import { config } from '../config';
import { AppError } from '../services/auth.service';
import { writeAuditLog } from '../services/audit.service';
import { logger } from '../utils/logger';
import { z } from 'zod';

const prisma = new PrismaClient();

const CreateAlertConfigSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  channel: z.enum(['EMAIL', 'SLACK', 'WEBHOOK']),
  destination: z.string().trim().max(500).default(''),
  severityFilter: z.array(z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])).default(['HIGH', 'CRITICAL']),
  sourceFilter: z.array(z.string()).default([]),
  cooldownMinutes: z.number().int().min(1).max(1440).default(15),
});

const UpdateAlertConfigSchema = CreateAlertConfigSchema.partial();

const EMAIL_PATTERN = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** An empty EMAIL destination means: email the account that owns the rule. */
function destinationError(channel: AlertChannel, destination: string): string | null {
  if (channel !== 'EMAIL' && !destination) {
    return 'Destination is required for this channel';
  }
  if (channel === 'EMAIL' && destination) {
    const valid = destination
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .every((item) => EMAIL_PATTERN.test(item));
    if (!valid) {
      return 'Enter valid email addresses separated by commas';
    }
  }
  return null;
}

export class AlertConfigController {
  /**
   * GET /api/v1/alert-configs
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const configs = await prisma.alertConfig.findMany({
        where: { userId: req.user!.userId },
        orderBy: { createdAt: 'desc' },
      });
      res.status(200).json({ status: 'success', data: { alertConfigs: configs } });
    } catch (error) {
      logger.error('Failed to list alert configs', { error });
      res.status(500).json({ status: 'error', message: 'Failed to fetch alert configurations' });
    }
  }

  /**
   * GET /api/v1/alert-configs/:id
   */
  async getById(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const config = await prisma.alertConfig.findUnique({
        where: { id },
      });

      if (!config) {
        res.status(404).json({ status: 'error', message: 'Alert configuration not found' });
        return;
      }

      if (config.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to view this config' });
        return;
      }

      res.status(200).json({ status: 'success', data: { alertConfig: config } });
    } catch (error) {
      logger.error('Failed to get alert config', { error });
      res.status(500).json({ status: 'error', message: 'Failed to fetch alert configuration' });
    }
  }

  /**
   * POST /api/v1/alert-configs
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const data = CreateAlertConfigSchema.parse(req.body);
      const invalid = destinationError(data.channel, data.destination);
      if (invalid) {
        res.status(400).json({ status: 'error', message: invalid });
        return;
      }

      const config = await prisma.alertConfig.create({
        data: {
          ...data,
          channel: data.channel as AlertChannel,
          severityFilter: data.severityFilter as AlertSeverity[],
          userId: req.user!.userId,
        },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'CREATE',
        resource: 'alert_config',
        resourceId: config.id,
        details: { name: config.name, channel: config.channel },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('Alert config created', { configId: config.id, userId: req.user!.userId });

      res.status(201).json({
        status: 'success',
        message: 'Alert configuration created',
        data: { alertConfig: config },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          status: 'error',
          message: 'Validation failed',
          errors: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        });
        return;
      }
      logger.error('Failed to create alert config', { error });
      res.status(500).json({ status: 'error', message: 'Failed to create alert configuration' });
    }
  }

  /**
   * PATCH /api/v1/alert-configs/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.alertConfig.findUnique({
        where: { id },
      });

      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Alert configuration not found' });
        return;
      }

      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to update this config' });
        return;
      }

      const data = UpdateAlertConfigSchema.parse(req.body);
      const nextDestination = ((data.destination ?? existing.destination) ?? '').trim();
      const invalid = destinationError(data.channel ?? existing.channel, nextDestination);
      if (invalid) {
        res.status(400).json({ status: 'error', message: invalid });
        return;
      }

      const updated = await prisma.alertConfig.update({
        where: { id },
        data: {
          ...data,
          channel: data.channel as AlertChannel | undefined,
          severityFilter: data.severityFilter as AlertSeverity[] | undefined,
        },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'alert_config',
        resourceId: id,
        details: { fields: Object.keys(data) },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json({
        status: 'success',
        message: 'Alert configuration updated',
        data: { alertConfig: updated },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          status: 'error',
          message: 'Validation failed',
          errors: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
        });
        return;
      }
      logger.error('Failed to update alert config', { error });
      res.status(500).json({ status: 'error', message: 'Failed to update alert configuration' });
    }
  }

  /**
   * POST /api/v1/alert-configs/:id/test
   * Send one sample alert through this rule to check the destination.
   */
  async test(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.alertConfig.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Alert configuration not found' });
        return;
      }
      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to test this config' });
        return;
      }
      if (!existing.isActive) {
        res.status(400).json({ status: 'error', message: 'This rule is not active' });
        return;
      }

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (config.internal.alertServiceToken) {
        headers['x-alert-service-token'] = config.internal.alertServiceToken;
      }

      let upstream: globalThis.Response;
      try {
        upstream = await fetch(`${config.services.alertService}/api/v1/rules/${id}/test`, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(15000),
        });
      } catch (error) {
        logger.error('Alert service unreachable for test alert', { error, configId: id });
        res.status(502).json({ status: 'error', message: 'Could not reach the alert service.' });
        return;
      }

      const body = (await upstream.json().catch(() => ({}))) as {
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!upstream.ok) {
        res.status(502).json({
          status: 'error',
          message: body.message || 'Test alert could not be sent',
        });
        return;
      }

      logger.info('Test alert sent', { configId: id, userId: req.user!.userId });

      const resolvedDestination =
        typeof body.data?.['destination'] === 'string' && body.data['destination']
          ? body.data['destination']
          : existing.destination;
      res.status(200).json({
        status: 'success',
        message: `Test alert sent to ${resolvedDestination}`,
        data: body.data ?? {},
      });
    } catch (error) {
      logger.error('Failed to send test alert', { error });
      res.status(500).json({ status: 'error', message: 'Failed to send test alert' });
    }
  }

  /**
   * DELETE /api/v1/alert-configs/:id
   */
  async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.alertConfig.findUnique({
        where: { id },
      });

      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Alert configuration not found' });
        return;
      }

      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to delete this config' });
        return;
      }

      await prisma.alertConfig.delete({ where: { id } });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'DELETE',
        resource: 'alert_config',
        resourceId: id,
        details: { name: existing.name },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('Alert config deleted', { configId: id, userId: req.user!.userId });

      res.status(200).json({ status: 'success', message: 'Alert configuration deleted' });
    } catch (error) {
      logger.error('Failed to delete alert config', { error });
      res.status(500).json({ status: 'error', message: 'Failed to delete alert configuration' });
    }
  }
}
