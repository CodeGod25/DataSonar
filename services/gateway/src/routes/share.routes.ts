import jwt from 'jsonwebtoken';
import { Router, Request, Response } from 'express';
import { config } from '../config';
import { authenticate, authorize } from '../middleware/auth.middleware';
import { logger } from '../utils/logger';

const router = Router();

/**
 * POST /api/v1/share/dashboard-link
 * Makes a read-only link for the public overview page. The link is valid for
 * 7 days and can read only the public overview endpoint.
 */
router.post(
  '/dashboard-link',
  authenticate,
  authorize('ADMIN', 'EDITOR'),
  (_req: Request, res: Response) => {
    try {
      const expiresIn = '7d';
      const token = jwt.sign({ type: 'dashboard-share', scope: 'overview' }, config.jwt.secret, {
        expiresIn,
      } as jwt.SignOptions);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      res.status(200).json({
        status: 'success',
        message: 'Read-only dashboard link created.',
        data: { token, expiresAt },
      });
    } catch (error) {
      logger.error('Failed to create dashboard share link', { error });
      res.status(500).json({ status: 'error', message: 'Could not create share link' });
    }
  }
);

export default router;
