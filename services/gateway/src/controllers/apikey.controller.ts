import { Request, Response } from 'express';
import { ApiKeyService } from '../services/apikey.service';
import { AppError } from '../services/auth.service';
import { writeAuditLog } from '../services/audit.service';
import { config } from '../config';
import { logger } from '../utils/logger';
import { CreateApiKeySchema } from '../schemas/auth.schema';

const apiKeyService = new ApiKeyService();

export class ApiKeyController {
  /**
   * POST /api/v1/auth/api-keys
   * Generate a new API key. Returns rawKey ONCE — cannot be retrieved again.
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const { name, scopes, expiresInDays } = CreateApiKeySchema.parse(req.body);
      const result = await apiKeyService.generateApiKey(
        req.user!.userId,
        name,
        scopes,
        expiresInDays
      );

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'CREATE',
        resource: 'api_key',
        resourceId: result.id,
        details: { name: result.name, scopes: result.scopes },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(201).json({
        status: 'success',
        message: 'API key created. Store the rawKey securely — it will not be shown again.',
        data: result,
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Failed to create API key', { error });
      res.status(500).json({ status: 'error', message: 'Failed to create API key' });
    }
  }

  /**
   * GET /api/v1/auth/api-keys
   * List all API keys for the authenticated user.
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const keys = await apiKeyService.listApiKeys(req.user!.userId);
      res.status(200).json({ status: 'success', data: { apiKeys: keys } });
    } catch (error) {
      logger.error('Failed to list API keys', { error });
      res.status(500).json({ status: 'error', message: 'Failed to list API keys' });
    }
  }

  /**
   * POST /api/v1/auth/api-keys/:id/rotate
   * Replace an active key with a new secret. The old key stops working.
   */
  async rotate(req: Request, res: Response): Promise<void> {
    try {
      const keyId = req.params['id'] as string;
      const result = await apiKeyService.rotateApiKey(keyId, req.user!.userId);

      await writeAuditLog({
        userId: req.user!.userId,
        action: 'UPDATE',
        resource: 'api_key',
        resourceId: result.id,
        details: { name: result.name, rotatedFrom: keyId, scopes: result.scopes },
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.status(201).json({
        status: 'success',
        message: 'API key rotated. Store the new rawKey securely — it will not be shown again.',
        data: result,
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Failed to rotate API key', { error });
      res.status(500).json({ status: 'error', message: 'Failed to rotate API key' });
    }
  }

  /**
   * DELETE /api/v1/auth/api-keys/:id
   * Revoke an API key.
   */
  async revoke(req: Request, res: Response): Promise<void> {
    try {
      const keyId = req.params['id'] as string;
      await apiKeyService.revokeApiKey(keyId, req.user!.userId);
      await writeAuditLog({
        userId: req.user!.userId,
        action: 'DELETE',
        resource: 'api_key',
        resourceId: keyId,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      res.status(200).json({ status: 'success', message: 'API key revoked successfully' });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Failed to revoke API key', { error });
      res.status(500).json({ status: 'error', message: 'Failed to revoke API key' });
    }
  }

  /**
   * POST /api/v1/auth/api-keys/verify
   * Internal service-to-service check used by the ingestion service.
   * Requires the shared X-Internal-Token header.
   */
  async verify(req: Request, res: Response): Promise<void> {
    const token = req.headers['x-internal-token'];
    if (!token || token !== config.internal.apiToken) {
      res.status(403).json({ status: 'error', message: 'Forbidden' });
      return;
    }

    const rawKey = req.headers['x-api-key'] as string | undefined;
    if (!rawKey) {
      res.status(401).json({ valid: false, message: 'API key is required' });
      return;
    }

    try {
      const result = await apiKeyService.validateApiKey(rawKey);
      res.status(200).json({ valid: true, ...result });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ valid: false, message: error.message });
        return;
      }
      logger.error('API key verify failed', { error });
      res.status(500).json({ valid: false, message: 'Could not verify API key' });
    }
  }
}
