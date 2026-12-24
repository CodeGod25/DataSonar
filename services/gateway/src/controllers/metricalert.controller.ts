import { Request, Response } from 'express';
import { PrismaClient, AlertChannel, AlertSeverity } from '../generated/prisma/client';
import { config } from '../config';
import { writeAuditLog } from '../services/audit.service';
import { logger } from '../utils/logger';
import { z } from 'zod';

const prisma = new PrismaClient();

const METRICS = ['quality_score', 'record_count', 'anomaly_count', 'no_events'] as const;

const CreateMetricRuleSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  pipeline: z.string().max(200).default(''),
  metric: z.enum(METRICS),
  comparator: z.enum(['lt', 'gt']).default('lt'),
  threshold: z.number().default(0),
  windowMinutes: z.number().int().min(1).max(1440).default(15),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('HIGH'),
  channel: z.enum(['EMAIL', 'SLACK', 'WEBHOOK']),
  destination: z.string().trim().max(500).default(''),
  cooldownMinutes: z.number().int().min(1).max(1440).default(15),
  isActive: z.boolean().default(true),
});

const UpdateMetricRuleSchema = CreateMetricRuleSchema.partial();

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

export class MetricAlertController {
  /**
   * GET /api/v1/metric-alert-rules
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const rules = await prisma.metricAlertRule.findMany({
        where: { userId: req.user!.userId },
        orderBy: { createdAt: 'desc' },
      });
      res.status(200).json({ status: 'success', data: { rules } });
    } catch (error) {
      logger.error('Failed to list metric alert rules', { error });
      res.status(500).json({ status: 'error', message: 'Failed to fetch metric alert rules' });
    }
  }

  /**
   * POST /api/v1/metric-alert-rules
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const data = CreateMetricRuleSchema.parse(req.body);
      const invalid = destinationError(data.channel, data.destination);
      if (invalid) {
        res.status(400).json({ status: 'error', message: invalid });
        return;
      }
      const rule = await prisma.metricAlertRule.create({
        data: {
          ...data,
          pipeline: data.pipeline.trim(),
          severity: data.severity as AlertSeverity,
          channel: data.channel as AlertChannel,
          userId: req.user!.userId,
        },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'CREATE',
        resource: 'metric_alert_rule',
        resourceId: rule.id,
        details: { name: rule.name, metric: rule.metric },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(201).json({
        status: 'success',
        message: 'Metric alert rule created',
        data: { rule },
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
      logger.error('Failed to create metric alert rule', { error });
      res.status(500).json({ status: 'error', message: 'Failed to create metric alert rule' });
    }
  }

  /**
   * PATCH /api/v1/metric-alert-rules/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.metricAlertRule.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Metric alert rule not found' });
        return;
      }
      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to update this rule' });
        return;
      }

      const data = UpdateMetricRuleSchema.parse(req.body);
      const nextDestination = ((data.destination ?? existing.destination) ?? '').trim();
      const invalid = destinationError(data.channel ?? existing.channel, nextDestination);
      if (invalid) {
        res.status(400).json({ status: 'error', message: invalid });
        return;
      }
      const updated = await prisma.metricAlertRule.update({
        where: { id },
        data: {
          ...data,
          pipeline: data.pipeline === undefined ? undefined : data.pipeline.trim(),
          severity: data.severity as AlertSeverity | undefined,
          channel: data.channel as AlertChannel | undefined,
        },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'metric_alert_rule',
        resourceId: id,
        details: { fields: Object.keys(data) },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json({
        status: 'success',
        message: 'Metric alert rule updated',
        data: { rule: updated },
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
      logger.error('Failed to update metric alert rule', { error });
      res.status(500).json({ status: 'error', message: 'Failed to update metric alert rule' });
    }
  }

  /**
   * POST /api/v1/metric-alert-rules/:id/test
   * Send one sample alert through this rule to check the destination.
   */
  async test(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.metricAlertRule.findUnique({ where: { id } });

      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Metric alert rule not found' });
        return;
      }
      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to test this rule' });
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
        upstream = await fetch(`${config.services.alertService}/api/v1/metric-rules/${id}/test`, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(15000),
        });
      } catch (error) {
        logger.error('Alert service unreachable for metric rule test', { error, ruleId: id });
        res.status(502).json({ status: 'error', message: 'Could not reach the alert service.' });
        return;
      }

      const body = (await upstream.json().catch(() => ({}))) as {
        message?: string;
        data?: { destination?: string };
      };
      if (!upstream.ok) {
        res.status(502).json({
          status: 'error',
          message: body.message || 'Test alert could not be sent',
        });
        return;
      }

      const resolvedDestination = body.data?.destination || existing.destination;
      res.status(200).json({
        status: 'success',
        message: `Test alert sent to ${resolvedDestination}`,
      });
    } catch (error) {
      logger.error('Failed to send metric rule test alert', { error });
      res.status(500).json({ status: 'error', message: 'Failed to send test alert' });
    }
  }

  /**
   * DELETE /api/v1/metric-alert-rules/:id
   */
  async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const existing = await prisma.metricAlertRule.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ status: 'error', message: 'Metric alert rule not found' });
        return;
      }
      if (existing.userId !== req.user!.userId) {
        res.status(403).json({ status: 'error', message: 'Not authorized to delete this rule' });
        return;
      }

      await prisma.metricAlertRule.delete({ where: { id } });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'DELETE',
        resource: 'metric_alert_rule',
        resourceId: id,
        details: { name: existing.name },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json({ status: 'success', message: 'Metric alert rule deleted' });
    } catch (error) {
      logger.error('Failed to delete metric alert rule', { error });
      res.status(500).json({ status: 'error', message: 'Failed to delete metric alert rule' });
    }
  }
}
