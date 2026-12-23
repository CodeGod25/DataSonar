import request from 'supertest';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import authRoutes from '../src/routes/auth.routes';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient();

jest.setTimeout(30000);

// Minimal Express app for testing (no swagger, no morgan noise)
function createTestApp() {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use(cookieParser());
  app.use(
    rateLimit({ windowMs: 60_000, max: 200, standardHeaders: true, legacyHeaders: false })
  );
  app.use('/api/v1/auth', authRoutes);
  return app;
}

const app = createTestApp();

// Unique email per test run to avoid collisions
const uniqueEmail = `testuser_${Date.now()}@datasonar.test`;
const password = 'Test@1234!';
let accessToken: string;
let refreshToken: string;

describe('Auth Service — Integration Tests', () => {
  describe('POST /api/v1/auth/register', () => {
    it('201 — registers a new user that must verify email first', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: uniqueEmail,
        password,
        firstName: 'Test',
        lastName: 'User',
      });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.user.email).toBe(uniqueEmail);
      expect(res.body.data.user.emailVerified).toBe(false);
      expect(res.body.data.tokens).toBeUndefined();
      expect(typeof res.body.data.verificationSent).toBe('boolean');
      // Password must not leak
      expect(res.body.data.user.passwordHash).toBeUndefined();
    });

    it('409 — rejects duplicate email', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: uniqueEmail,
        password,
        firstName: 'Test',
        lastName: 'User',
      });

      expect(res.status).toBe(409);
      expect(res.body.status).toBe('error');
    });

    it('400 — rejects weak password', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: `weak_${Date.now()}@datasonar.test`,
        password: 'weak',
        firstName: 'Test',
        lastName: 'User',
      });

      expect(res.status).toBe(400);
      expect(res.body.errors).toBeDefined();
    });

    it('400 — rejects invalid email', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        email: 'not-an-email',
        password,
        firstName: 'Test',
        lastName: 'User',
      });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('403 — blocks sign-in before the email is verified', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: uniqueEmail,
        password,
      });

      expect(res.status).toBe(403);
      expect(res.body.message).toMatch(/not verified/i);
    });

    it('200 — returns tokens after the email is verified', async () => {
      await prisma.user.update({
        where: { email: uniqueEmail },
        data: { emailVerified: true },
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: uniqueEmail,
        password,
      });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      accessToken = res.body.data.tokens.accessToken;
      refreshToken = res.body.data.tokens.refreshToken;
      expect(accessToken).toBeTruthy();
      expect(refreshToken).toBeTruthy();
    });

    it('401 — rejects wrong password', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: uniqueEmail,
        password: 'WrongPassword!1',
      });

      expect(res.status).toBe(401);
    });

    it('401 — rejects unknown email', async () => {
      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'nobody@nowhere.com',
        password,
      });

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('200 — issues new access token from valid refresh token', async () => {
      const res = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.data.tokens.accessToken).toBeTruthy();
    });

    it('401 — rejects invalid refresh token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'garbage.token.here' });

      expect(res.status).toBe(401);
    });

    it('400 — rejects missing refresh token', async () => {
      const res = await request(app).post('/api/v1/auth/refresh').send({});
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/auth/profile', () => {
    it('200 — returns user profile with valid token', async () => {
      const res = await request(app)
        .get('/api/v1/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(uniqueEmail);
    });

    it('401 — rejects missing token', async () => {
      const res = await request(app).get('/api/v1/auth/profile');
      expect(res.status).toBe(401);
    });

    it('401 — rejects malformed token', async () => {
      const res = await request(app)
        .get('/api/v1/auth/profile')
        .set('Authorization', 'Bearer invalid.jwt.token');

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/resend-verification', () => {
    it('200 — always answers with a generic message', async () => {
      const res = await request(app)
        .post('/api/v1/auth/resend-verification')
        .send({ email: 'nobody@datasonar.test' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
    });

    it('200 — handles an existing account without revealing its state', async () => {
      const res = await request(app)
        .post('/api/v1/auth/resend-verification')
        .send({ email: uniqueEmail });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
    });
  });

  describe('Email verification and password reset', () => {
    it('400 — rejects an invalid reset token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token: 'garbage.reset.token', newPassword: 'NewTest@1234!' });

      expect(res.status).toBe(400);
    });

    it('200 — forgot password answers the same for a known email', async () => {
      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: uniqueEmail });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
    });

    it('200 — forgot password answers the same for an unknown email', async () => {
      const res = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'nobody@datasonar.test' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
    });
  });

  describe('POST /api/v1/auth/verify-email', () => {
    it('400 — rejects an invalid verification token', async () => {
      const res = await request(app)
        .post('/api/v1/auth/verify-email')
        .send({ token: 'garbage.verify.token' });

      expect(res.status).toBe(400);
    });

    it('400 — rejects a missing verification token', async () => {
      const res = await request(app).post('/api/v1/auth/verify-email').send({});

      expect(res.status).toBe(400);
    });
  });

  describe('API keys', () => {
    let createdKeyId: string;
    let createdRawKey: string;
    let rotatedKeyId: string;

    it('201 — creates an API key and returns rawKey once', async () => {
      const res = await request(app)
        .post('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Test Key', scopes: ['read'] });

      expect(res.status).toBe(201);
      expect(res.body.data.rawKey).toMatch(/^ds_/);
      expect(res.body.data.prefix).toBeDefined();
      createdKeyId = res.body.data.id;
      createdRawKey = res.body.data.rawKey;
    });

    it('201 — rotates a key into a new secret and revokes the old one', async () => {
      const res = await request(app)
        .post(`/api/v1/auth/api-keys/${createdKeyId}/rotate`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(201);
      expect(res.body.data.rawKey).toMatch(/^ds_/);
      expect(res.body.data.rawKey).not.toBe(createdRawKey);
      expect(res.body.data.name).toBe('Test Key');
      expect(res.body.data.scopes).toEqual(['read']);
      rotatedKeyId = res.body.data.id;

      const list = await request(app)
        .get('/api/v1/auth/api-keys')
        .set('Authorization', `Bearer ${accessToken}`);
      const oldKey = list.body.data.apiKeys.find((key: { id: string }) => key.id === createdKeyId);
      expect(oldKey.isActive).toBe(false);
    });

    it('401 — requires auth to create API key', async () => {
      const res = await request(app)
        .post('/api/v1/auth/api-keys')
        .send({ name: 'Test Key', scopes: ['read'] });

      expect(res.status).toBe(401);
    });

    it('400 — rejects rotating a revoked key', async () => {
      const res = await request(app)
        .post(`/api/v1/auth/api-keys/${createdKeyId}/rotate`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(400);
    });

    it('404 — rotate rejects an unknown key', async () => {
      const res = await request(app)
        .post('/api/v1/auth/api-keys/00000000-0000-0000-0000-000000000000/rotate')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
    });

    it('200 — revokes an API key', async () => {
      const res = await request(app)
        .delete(`/api/v1/auth/api-keys/${rotatedKeyId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
    });

    it('404 — revoke rejects an unknown key', async () => {
      const res = await request(app)
        .delete('/api/v1/auth/api-keys/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/v1/auth/change-password', () => {
    it('401 — requires auth', async () => {
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .send({ currentPassword: password, newPassword: 'NewTest@1234!' });

      expect(res.status).toBe(401);
    });

    it('401 — rejects a wrong current password', async () => {
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentPassword: 'WrongPassword!1', newPassword: 'NewTest@1234!' });

      expect(res.status).toBe(401);
    });

    it('200 — changes password and invalidates old refresh tokens', async () => {
      const newPassword = 'NewTest@1234!';
      const res = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentPassword: password, newPassword });

      expect(res.status).toBe(200);

      const oldRefresh = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
      expect(oldRefresh.status).toBe(401);

      const login = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: uniqueEmail, password: newPassword });
      expect(login.status).toBe(200);
      expect(login.body.data.tokens.refreshToken).toBeTruthy();
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: uniqueEmail } });
    await prisma.$disconnect();
  });
});
