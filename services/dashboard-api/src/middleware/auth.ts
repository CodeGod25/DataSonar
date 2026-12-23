import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config';

export interface JwtPayload {
  userId: string;
  email?: string;
  role?: string;
  type?: string;
  exp?: number;
}

function base64UrlDecode(part: string): Buffer {
  const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64');
}

/**
 * Verify an HS256 JWT made by the gateway. Uses no extra dependency.
 */
export function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [headerPart, payloadPart, signaturePart] = parts;

  try {
    const header = JSON.parse(base64UrlDecode(headerPart).toString('utf8')) as { alg?: string };
    if (header.alg !== 'HS256') {
      return null;
    }

    const expected = crypto
      .createHmac('sha256', config.auth.jwtSecret)
      .update(`${headerPart}.${payloadPart}`)
      .digest();
    const actual = base64UrlDecode(signaturePart);
    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadPart).toString('utf8')) as JwtPayload;
    if (payload.type === 'refresh') {
      return null;
    }
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
      return null;
    }
    // Read-only links made for the public share page have no user id.
    if (payload.type === 'dashboard-share') {
      return payload;
    }
    if (!payload.userId) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const payload = verifyJwt(header.slice(7));
  if (!payload || payload.type === 'dashboard-share' || !payload.userId) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  (req as Request & { user?: JwtPayload }).user = payload;
  next();
}
