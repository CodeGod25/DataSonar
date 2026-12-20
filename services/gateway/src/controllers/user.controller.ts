import { Request, Response } from 'express';
import { PrismaClient } from '../generated/prisma/client';
import { writeAuditLog } from '../services/audit.service';
import { logger } from '../utils/logger';
import { z } from 'zod';

const prisma = new PrismaClient();

const UpdateUserSchema = z
  .object({
    role: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  })
  .refine((data) => data.role !== undefined || data.status !== undefined, {
    message: 'Provide a role or status to update',
  });

const safeUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

export class UserController {
  /**
   * GET /api/v1/users
   */
  async list(_req: Request, res: Response): Promise<void> {
    try {
      const users = await prisma.user.findMany({
        select: safeUserSelect,
        orderBy: { createdAt: 'desc' },
      });
      res.status(200).json({ status: 'success', data: { users } });
    } catch (error) {
      logger.error('Failed to list users', { error });
      res.status(500).json({ status: 'error', message: 'Failed to fetch users' });
    }
  }

  /**
   * PATCH /api/v1/users/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params['id'] as string;
      const parsed = UpdateUserSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          status: 'error',
          message: 'Validation failed',
          errors: parsed.error.issues.map((issue) => ({
            field: issue.path.join('.'),
            message: issue.message,
          })),
        });
        return;
      }

      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ status: 'error', message: 'User not found' });
        return;
      }

      if (id === req.user!.userId) {
        res.status(400).json({
          status: 'error',
          message: 'You cannot change your own role or status',
        });
        return;
      }

      const updated = await prisma.user.update({
        where: { id },
        data: parsed.data,
        select: safeUserSelect,
      });

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'user',
        resourceId: id,
        details: parsed.data,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      logger.info('User updated by admin', {
        targetUserId: id,
        actorId: req.user!.userId,
        changes: parsed.data,
      });

      res.status(200).json({
        status: 'success',
        message: 'User updated',
        data: { user: updated },
      });
    } catch (error) {
      logger.error('Failed to update user', { error });
      res.status(500).json({ status: 'error', message: 'Failed to update user' });
    }
  }
}
