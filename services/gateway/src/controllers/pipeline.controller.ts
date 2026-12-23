import { Request, Response } from 'express';
import { PrismaClient, Pipeline } from '../generated/prisma/client';
import { config } from '../config';
import { AppError } from '../services/auth.service';
import { writeAuditLog } from '../services/audit.service';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export class PipelineController {
  /**
   * GET /api/v1/pipelines
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
      const offset = (page - 1) * limit;
      const status = req.query.status as string | undefined;

      const where = status ? { status: status as any } : {};

      const [pipelines, total] = await Promise.all([
        prisma.pipeline.findMany({
          where,
          skip: offset,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.pipeline.count({ where }),
      ]);

      res.status(200).json({
        status: 'success',
        data: {
          pipelines: pipelines.map((p: Pipeline) => ({
            ...p,
            eventCount: p.eventCount.toString(), // BigInt serialization
          })),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error) {
      logger.error('Failed to list pipelines', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to fetch pipelines',
      });
    }
  }

  /**
   * GET /api/v1/pipelines/:id
   */
  async getById(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const pipeline = await prisma.pipeline.findUnique({
        where: { id },
      });

      if (!pipeline) {
        res.status(404).json({
          status: 'error',
          message: 'Pipeline not found',
        });
        return;
      }

      res.status(200).json({
        status: 'success',
        data: {
          pipeline: {
            ...pipeline,
            eventCount: pipeline.eventCount.toString(),
          },
        },
      });
    } catch (error) {
      logger.error('Failed to get pipeline', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to fetch pipeline',
      });
    }
  }

  /**
   * POST /api/v1/pipelines
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const existing = await prisma.pipeline.findUnique({
        where: { name: req.body.name },
      });

      if (existing) {
        res.status(409).json({
          status: 'error',
          message: 'Pipeline with this name already exists',
        });
        return;
      }

      const pipeline = await prisma.pipeline.create({
        data: {
          name: req.body.name,
          description: req.body.description,
          sourceType: req.body.sourceType,
          sourceConfig: req.body.sourceConfig,
        },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'CREATE',
        resource: 'pipeline',
        resourceId: pipeline.id,
        details: { name: pipeline.name },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('Pipeline created', {
        pipelineId: pipeline.id,
        name: pipeline.name,
        createdBy: req.user!.userId,
      });

      res.status(201).json({
        status: 'success',
        message: 'Pipeline created',
        data: {
          pipeline: {
            ...pipeline,
            eventCount: pipeline.eventCount.toString(),
          },
        },
      });
    } catch (error) {
      logger.error('Failed to create pipeline', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to create pipeline',
      });
    }
  }

  /**
   * PATCH /api/v1/pipelines/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const existing = await prisma.pipeline.findUnique({
        where: { id },
      });

      if (!existing) {
        res.status(404).json({
          status: 'error',
          message: 'Pipeline not found',
        });
        return;
      }

      const pipeline = await prisma.pipeline.update({
        where: { id },
        data: req.body,
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'pipeline',
        resourceId: pipeline.id,
        details: { fields: Object.keys(req.body ?? {}) },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('Pipeline updated', {
        pipelineId: pipeline.id,
        updatedBy: req.user!.userId,
      });

      res.status(200).json({
        status: 'success',
        message: 'Pipeline updated',
        data: {
          pipeline: {
            ...pipeline,
            eventCount: pipeline.eventCount.toString(),
          },
        },
      });
    } catch (error) {
      logger.error('Failed to update pipeline', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to update pipeline',
      });
    }
  }

  /**
   * GET /api/v1/pipelines/:id/connector
   * Last connector run state for a database pipeline.
   */
  async connectorStatus(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const pipeline = await prisma.pipeline.findUnique({ where: { id } });
      if (!pipeline) {
        res.status(404).json({ status: 'error', message: 'Pipeline not found' });
        return;
      }

      const upstream = await fetch(
        `${config.services.ingestion}/api/v1/connectors/${encodeURIComponent(id)}/status`,
        {
          headers: { 'x-internal-token': config.internal.apiToken },
          signal: AbortSignal.timeout(10000),
        }
      );
      const body = (await upstream.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: Record<string, unknown>;
      };
      if (!upstream.ok) {
        res.status(upstream.status === 404 ? 404 : 502).json({
          status: 'error',
          message: body.message || 'Could not load connector status',
        });
        return;
      }

      const sourceConfig = (pipeline.sourceConfig ?? {}) as Record<string, unknown>;
      const rawInterval = Number(sourceConfig.intervalSeconds);
      const intervalSeconds = Number.isFinite(rawInterval) && rawInterval >= 0 ? rawInterval : 0;
      const schedule = {
        intervalSeconds,
        pipelineStatus: pipeline.status,
        enabled: pipeline.status !== 'PAUSED' && intervalSeconds > 0,
      };

      res.status(200).json({
        status: 'success',
        data: { ...(body.data ?? {}), schedule },
      });
    } catch (error) {
      logger.error('Failed to get connector status', { error });
      res.status(502).json({ status: 'error', message: 'Could not reach the ingestion service.' });
    }
  }

  /**
   * POST /api/v1/pipelines/:id/connector/run
   * Run a database connector now.
   */
  async runConnector(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const pipeline = await prisma.pipeline.findUnique({ where: { id } });
      if (!pipeline) {
        res.status(404).json({ status: 'error', message: 'Pipeline not found' });
        return;
      }
      if (pipeline.sourceType !== 'database') {
        res.status(400).json({ status: 'error', message: 'This pipeline is not a database pipeline' });
        return;
      }

      const upstream = await fetch(
        `${config.services.ingestion}/api/v1/connectors/${encodeURIComponent(id)}/run`,
        {
          method: 'POST',
          headers: { 'x-internal-token': config.internal.apiToken },
          signal: AbortSignal.timeout(60000),
        }
      );
      const body = (await upstream.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!upstream.ok) {
        res.status(upstream.status >= 500 ? 502 : upstream.status).json({
          status: 'error',
          message: body.message || 'Connector run failed',
        });
        return;
      }

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'pipeline_connector',
        resourceId: id,
        details: { action: 'run', name: pipeline.name },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(200).json({ status: 'success', data: body.data ?? {} });
    } catch (error) {
      logger.error('Failed to run connector', { error });
      res.status(502).json({ status: 'error', message: 'Could not reach the ingestion service.' });
    }
  }

  /**
   * POST /api/v1/pipelines/connector/test
   * Test database connection details before saving.
   */
  async testConnector(req: Request, res: Response): Promise<void> {
    try {
      const upstream = await fetch(`${config.services.ingestion}/api/v1/connectors/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-token': config.internal.apiToken,
        },
        body: JSON.stringify(req.body ?? {}),
        signal: AbortSignal.timeout(30000),
      });
      const body = (await upstream.json().catch(() => ({}))) as {
        status?: string;
        message?: string;
        data?: Record<string, unknown>;
      };

      if (!upstream.ok) {
        res.status(upstream.status === 400 ? 400 : 422).json({
          status: 'error',
          message: body.message || 'Connection test failed',
        });
        return;
      }

      res.status(200).json({
        status: 'success',
        message: body.message || 'Connection OK',
        data: body.data ?? {},
      });
    } catch (error) {
      logger.error('Failed to test connector', { error });
      res.status(502).json({ status: 'error', message: 'Could not reach the ingestion service.' });
    }
  }

  /**
   * DELETE /api/v1/pipelines/:id
   */
  async delete(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const existing = await prisma.pipeline.findUnique({
        where: { id },
      });

      if (!existing) {
        res.status(404).json({
          status: 'error',
          message: 'Pipeline not found',
        });
        return;
      }

      await prisma.pipeline.delete({
        where: { id },
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'DELETE',
        resource: 'pipeline',
        resourceId: id,
        details: { name: existing.name },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('Pipeline deleted', {
        pipelineId: id,
        deletedBy: req.user!.userId,
      });

      res.status(200).json({
        status: 'success',
        message: 'Pipeline deleted',
      });
    } catch (error) {
      logger.error('Failed to delete pipeline', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to delete pipeline',
      });
    }
  }
}