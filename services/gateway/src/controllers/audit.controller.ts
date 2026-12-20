import { Request, Response } from 'express';
import { AuditAction } from '../generated/prisma/client';
import { listAuditLogs } from '../services/audit.service';
import { logger } from '../utils/logger';

const ACTIONS: AuditAction[] = ['LOGIN', 'LOGOUT', 'CREATE', 'UPDATE', 'DELETE', 'API_CALL'];

export class AuditController {
  /**
   * GET /api/v1/audit-logs?limit=50&offset=0&action=CREATE&resource=pipeline
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const rawLimit = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(200, Math.max(1, Math.round(rawLimit)))
        : 50;
      const rawOffset = Number(req.query.offset ?? 0);
      const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.round(rawOffset)) : 0;

      const rawAction = typeof req.query.action === 'string' ? req.query.action.toUpperCase() : '';
      const action = ACTIONS.includes(rawAction as AuditAction)
        ? (rawAction as AuditAction)
        : undefined;
      const resource =
        typeof req.query.resource === 'string' && req.query.resource.trim()
          ? req.query.resource.trim()
          : undefined;

      const { logs, total } = await listAuditLogs({ limit, offset, action, resource });
      res.status(200).json({ status: 'success', data: { logs, total, limit, offset } });
    } catch (error) {
      logger.error('Failed to list audit logs', { error });
      res.status(500).json({ status: 'error', message: 'Failed to fetch audit logs' });
    }
  }
}
