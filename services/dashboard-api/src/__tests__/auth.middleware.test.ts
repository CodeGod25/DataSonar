import crypto from 'crypto';
import { config } from '../config';
import { verifyJwt } from '../middleware/auth';

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function signToken(payload: Record<string, unknown>): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', config.auth.jwtSecret)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64Url(signature)}`;
}

describe('dashboard-api verifyJwt', () => {
  it('accepts a valid access token', () => {
    const token = signToken({
      userId: 'user-1',
      email: 'user@example.com',
      role: 'VIEWER',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    expect(verifyJwt(token)).toMatchObject({ userId: 'user-1', email: 'user@example.com' });
  });

  it('rejects a token with a bad signature', () => {
    const token = signToken({ userId: 'user-1', exp: Math.floor(Date.now() / 1000) + 3600 });
    expect(verifyJwt(`${token}tampered`)).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = signToken({ userId: 'user-1', exp: Math.floor(Date.now() / 1000) - 10 });
    expect(verifyJwt(token)).toBeNull();
  });

  it('rejects a refresh token and malformed input', () => {
    const refresh = signToken({ userId: 'user-1', type: 'refresh' });
    expect(verifyJwt(refresh)).toBeNull();
    expect(verifyJwt('not-a-token')).toBeNull();
  });
});
