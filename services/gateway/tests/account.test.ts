import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import authRoutes from '../src/routes/auth.routes';
import shareRoutes from '../src/routes/share.routes';
import alertDeliveryRoutes from '../src/routes/alertdelivery.routes';
import { PrismaClient } from '../src/generated/prisma/client';
import { config } from '../src/config';

const prisma = new PrismaClient();

jest.setTimeout(30000);

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/share', shareRoutes);
  app.use('/api/v1/alert-deliveries', alertDeliveryRoutes);
  return app;
}

const app = createTestApp();

const email = `account_test_${Date.now()}@datasonar.test`;
const newEmail = `account_test_new_${Date.now()}@datasonar.test`;
const password = 'Test@1234!';
let accessToken: string;
let userId: string;

describe('Account and share API — Integration Tests', () => {
  beforeAll(async () => {
    await request(app).post('/api/v1/auth/register').send({
      email,
      password,
      firstName: 'Account',
      lastName: 'Tester',
    });

    const user = await prisma.user.update({
      where: { email },
      data: { emailVerified: true, role: 'ADMIN' },
    });
    userId = user.id;

    const res = await request(app).post('/api/v1/auth/login').send({ email, password });
    accessToken = res.body.data.tokens.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [email, newEmail] } } });
    await prisma.$disconnect();
  });

  it('PATCH profile keeps email verified when the email does not change', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ firstName: 'Renamed' });

    expect(res.status).toBe(200);
    expect(res.body.data.user.firstName).toBe('Renamed');
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(res.body.data.verificationSent).toBe(false);
  });

  it('PATCH profile with a new email needs a new verification link', async () => {
    const res = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ email: newEmail });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(newEmail);
    expect(res.body.data.user.emailVerified).toBe(false);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const secret = `${config.jwt.secret}:${user.passwordHash}`;

    // A link made for the old email must not verify the new email.
    const oldToken = jwt.sign(
      { userId, email, type: 'email-verification' },
      secret,
      { expiresIn: '1h' }
    );
    const oldRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: oldToken });
    expect(oldRes.status).toBe(400);

    const newToken = jwt.sign(
      { userId, email: newEmail, type: 'email-verification' },
      secret,
      { expiresIn: '1h' }
    );
    const newRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: newToken });
    expect(newRes.status).toBe(200);

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    expect(updated.emailVerified).toBe(true);
  });

  it('role changes take effect at once for the same access token', async () => {
    await prisma.user.update({ where: { id: userId }, data: { role: 'VIEWER' } });
    const denied = await request(app)
      .post('/api/v1/share/dashboard-link')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(denied.status).toBe(403);

    await prisma.user.update({ where: { id: userId }, data: { role: 'ADMIN' } });
    const allowed = await request(app)
      .post('/api/v1/share/dashboard-link')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.token).toBeTruthy();
    expect(allowed.body.data.expiresAt).toBeTruthy();

    const decoded = jwt.verify(allowed.body.data.token, config.jwt.secret) as {
      type?: string;
      userId?: string;
    };
    expect(decoded.type).toBe('dashboard-share');
    expect(decoded.userId).toBeUndefined();
  });

  it('a share token cannot use normal API routes', async () => {
    const share = await request(app)
      .post('/api/v1/share/dashboard-link')
      .set('Authorization', `Bearer ${accessToken}`);
    const res = await request(app)
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${share.body.data.token}`);
    expect(res.status).toBe(401);
  });

  it('a suspended account is refused at once', async () => {
    await prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } });
    const res = await request(app)
      .get('/api/v1/auth/profile')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
    await prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
  });

  it('requires admin or editor to create a share link', async () => {
    const res = await request(app).post('/api/v1/share/dashboard-link');
    expect(res.status).toBe(401);
  });

  it('resend rejects an invalid delivery id and forwards a valid one', async () => {
    const bad = await request(app)
      .post('/api/v1/alert-deliveries/not-a-uuid/resend')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(bad.status).toBe(400);

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'success', message: 'Alert resent' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }) as Response
    );

    const ok = await request(app)
      .post('/api/v1/alert-deliveries/00000000-0000-0000-0000-000000000000/resend')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(ok.status).toBe(200);
    expect(ok.body.message).toBe('Alert resent');
    expect(fetchSpy).toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
