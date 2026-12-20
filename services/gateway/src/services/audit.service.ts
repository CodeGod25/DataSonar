import { PrismaClient, AuditAction } from '../generated/prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export interface AuditLogInput {
  userId?: string | null;
  action: AuditAction;
  resource: string;
  resourceId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuditLogQuery {
  limit: number;
  offset: number;
  action?: AuditAction;
  resource?: string;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        resource: input.resource,
        resourceId: input.resourceId ?? null,
        details: (input.details ?? undefined) as never,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch (error) {
    logger.warn('Failed to write audit log', { error, action: input.action });
  }
}

export async function listAuditLogs(query: AuditLogQuery) {
  const where: { action?: AuditAction; resource?: string } = {};
  if (query.action) {
    where.action = query.action;
  }
  if (query.resource) {
    where.resource = query.resource;
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip: query.offset,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total };
}

export async function cleanupOldAuditLogs(days: number): Promise<number> {
  const safeDays = Math.max(1, days);
  const cutoff = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const result = await prisma.auditLog.deleteMany({
    where: { createdAt: { lt: cutoff } },
  });
  return result.count;
}
