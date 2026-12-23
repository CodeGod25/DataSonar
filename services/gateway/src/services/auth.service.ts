import crypto from 'crypto';
import { PrismaClient, User, Role } from '../generated/prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { logger } from '../utils/logger';
import { sendPasswordResetEmail, sendVerificationEmail } from '../utils/mailer';
import { RegisterInput, LoginInput } from '../schemas/auth.schema';

const prisma = new PrismaClient();

export interface JwtPayload {
  userId: string;
  email: string;
  role: Role;
  type?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface SafeUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  status: string;
  emailVerified: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}

function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export class AuthService {
  async register(input: RegisterInput): Promise<{ user: SafeUser; verificationSent: boolean }> {
    const verificationRequired = config.auth.emailVerificationRequired;

    // Hash password before the transaction starts.
    const passwordHash = await bcrypt.hash(input.password, config.bcrypt.saltRounds);

    // The first account on a new install becomes ADMIN, so a fresh local
    // database always has someone who can manage users and pipelines.
    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { email: input.email },
      });

      if (existing) {
        throw new AppError('Email already registered', 409);
      }

      const userCount = await tx.user.count();
      const role = userCount === 0 ? Role.ADMIN : Role.VIEWER;

      return tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          role,
          emailVerified: !verificationRequired,
        },
      });
    });

    const verificationSent = verificationRequired ? await this.sendVerification(user) : false;

    // Audit log
    await this.createAuditLog(user.id, 'CREATE', 'user', user.id, { role: user.role });

    logger.info('User registered successfully', {
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return { user: toSafeUser(user), verificationSent };
  }

  private async sendVerification(user: User): Promise<boolean> {
    const token = jwt.sign(
      { userId: user.id, email: user.email, type: 'email-verification' },
      this.resetSecret(user.passwordHash),
      { expiresIn: '24h' } as jwt.SignOptions
    );
    const verifyUrl = `${config.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;

    try {
      return await sendVerificationEmail(user.email, verifyUrl);
    } catch (error) {
      logger.error('Failed to send verification email', { error, userId: user.id });
      return false;
    }
  }

  /**
   * Mark an account as verified from a valid verification token.
   */
  async verifyEmail(token: string): Promise<void> {
    const decoded = jwt.decode(token) as
      | { userId?: string; email?: string; type?: string }
      | string
      | null;
    if (
      !decoded ||
      typeof decoded === 'string' ||
      !decoded.userId ||
      decoded.type !== 'email-verification'
    ) {
      throw new AppError('Invalid or expired verification link', 400);
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) {
      throw new AppError('Invalid or expired verification link', 400);
    }

    // The link belongs to the email address it was sent to. An old link then
    // stops working after the user changes their email.
    if (!decoded.email || decoded.email !== user.email) {
      throw new AppError('Invalid or expired verification link', 400);
    }

    try {
      jwt.verify(token, this.resetSecret(user.passwordHash));
    } catch {
      throw new AppError('Invalid or expired verification link', 400);
    }

    if (!user.emailVerified) {
      await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: true },
      });
      await this.createAuditLog(user.id, 'UPDATE', 'user', user.id, {
        field: 'emailVerified',
      });
      logger.info('Email verified', { userId: user.id });
    }
  }

  /**
   * Send a new verification link when the account exists and is not verified.
   * Never reveals whether the email is registered.
   */
  async resendVerification(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE' || user.emailVerified) {
      return;
    }
    await this.sendVerification(user);
  }

  async login(input: LoginInput, ipAddress?: string, userAgent?: string): Promise<{ user: SafeUser; tokens: AuthTokens }> {
    // Find user
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError('Account is not active. Contact administrator.', 403);
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(input.password, user.passwordHash);

    if (!isValidPassword) {
      throw new AppError('Invalid email or password', 401);
    }

    if (!user.emailVerified) {
      throw new AppError(
        'Email is not verified. Open the link in your verification email first.',
        403
      );
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Generate tokens
    const tokens = this.generateTokens(user);

    // Audit log
    await this.createAuditLog(user.id, 'LOGIN', 'user', user.id, { ipAddress, userAgent });

    logger.info('User logged in', { userId: user.id, email: user.email });

    return { user: toSafeUser(user), tokens };
  }

  async getProfile(userId: string): Promise<SafeUser> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    return toSafeUser(user);
  }

  async updateProfile(
    userId: string,
    data: Partial<{ firstName: string; lastName: string; email: string }>
  ): Promise<{ user: SafeUser; verificationSent: boolean }> {
    const current = await prisma.user.findUnique({ where: { id: userId } });
    if (!current) {
      throw new AppError('User not found', 404);
    }

    const update: Partial<{
      firstName: string;
      lastName: string;
      email: string;
      emailVerified: boolean;
    }> = {};
    if (data.firstName !== undefined) update.firstName = data.firstName;
    if (data.lastName !== undefined) update.lastName = data.lastName;

    let emailChanged = false;
    if (data.email !== undefined && data.email !== current.email) {
      const existing = await prisma.user.findUnique({ where: { email: data.email } });
      if (existing && existing.id !== userId) {
        throw new AppError('Email already in use', 409);
      }
      update.email = data.email;
      emailChanged = true;
      // On a real server the new email must be verified before the next sign-in.
      if (config.auth.emailVerificationRequired) {
        update.emailVerified = false;
      }
    }

    if (Object.keys(update).length === 0) {
      return { user: toSafeUser(current), verificationSent: false };
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: update,
    });

    await this.createAuditLog(userId, 'UPDATE', 'user', userId, { fields: Object.keys(update) });

    const verificationSent =
      emailChanged && config.auth.emailVerificationRequired
        ? await this.sendVerification(user)
        : false;

    return { user: toSafeUser(user), verificationSent };
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new AppError('User not found', 404);
    }

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new AppError('Current password is incorrect', 401);
    }

    const passwordHash = await bcrypt.hash(newPassword, config.bcrypt.saltRounds);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await this.createAuditLog(userId, 'UPDATE', 'user', userId, { field: 'password' });

    logger.info('Password changed', { userId });
  }

  /**
   * Send a password reset link when the account exists. Never reveals
   * whether the email is registered.
   */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') {
      return;
    }

    const token = jwt.sign(
      { userId: user.id, type: 'password-reset' },
      this.resetSecret(user.passwordHash),
      { expiresIn: '15m' } as jwt.SignOptions
    );
    const resetUrl = `${config.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;

    try {
      await sendPasswordResetEmail(user.email, resetUrl);
      logger.info('Password reset email sent', { userId: user.id });
    } catch (error) {
      logger.error('Failed to send password reset email', { error, userId: user.id });
    }
  }

  /**
   * Set a new password from a valid reset token.
   * The token is bound to the current password hash, so it stops working
   * after the password changes.
   */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    const decoded = jwt.decode(token) as { userId?: string; type?: string } | string | null;
    if (!decoded || typeof decoded === 'string' || !decoded.userId || decoded.type !== 'password-reset') {
      throw new AppError('Invalid or expired reset token', 400);
    }

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user) {
      throw new AppError('Invalid or expired reset token', 400);
    }

    try {
      jwt.verify(token, this.resetSecret(user.passwordHash));
    } catch {
      throw new AppError('Invalid or expired reset token', 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, config.bcrypt.saltRounds);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await this.createAuditLog(user.id, 'UPDATE', 'user', user.id, {
      field: 'password',
      via: 'password_reset',
    });
    logger.info('Password reset completed', { userId: user.id });
  }

  private resetSecret(passwordHash: string): string {
    return `${config.jwt.secret}:${passwordHash}`;
  }

  generateTokens(user: User): AuthTokens {
    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    } as jwt.SignOptions);

    // Bind the refresh token to the current password hash. A password change
    // or reset then makes old refresh tokens stop working.
    const refreshToken = jwt.sign(
      { userId: user.id, type: 'refresh', ver: this.tokenVersion(user.passwordHash) },
      config.jwt.secret,
      { expiresIn: config.jwt.refreshExpiresIn } as jwt.SignOptions
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: config.jwt.expiresIn,
    };
  }

  /**
   * Issue new tokens from a valid refresh token.
   */
  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    let payload: { userId?: string; type?: string; ver?: string };
    try {
      payload = jwt.verify(refreshToken, config.jwt.secret) as typeof payload;
    } catch {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    if (payload.type !== 'refresh' || !payload.userId) {
      throw new AppError('Invalid token type', 401);
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user || user.status !== 'ACTIVE') {
      throw new AppError('Invalid or expired refresh token', 401);
    }

    if (payload.ver !== this.tokenVersion(user.passwordHash)) {
      throw new AppError('Session is no longer valid. Sign in again.', 401);
    }

    return this.generateTokens(user);
  }

  private tokenVersion(passwordHash: string): string {
    return crypto
      .createHmac('sha256', config.jwt.secret)
      .update(passwordHash)
      .digest('hex')
      .slice(0, 16);
  }

  verifyToken(token: string): JwtPayload {
    try {
      return jwt.verify(token, config.jwt.secret) as JwtPayload;
    } catch {
      throw new AppError('Invalid or expired token', 401);
    }
  }

  private async createAuditLog(
    userId: string,
    action: 'LOGIN' | 'LOGOUT' | 'CREATE' | 'UPDATE' | 'DELETE' | 'API_CALL',
    resource: string,
    resourceId?: string,
    details?: Record<string, unknown>,
    ipAddress?: string,
    userAgent?: string
  ): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          userId,
          action,
          resource,
          resourceId,
          details: details ? (details as any) : undefined,
          ipAddress,
          userAgent,
        },
      });
    } catch (error) {
      logger.warn('Failed to create audit log', { error, userId, action });
    }
  }
}

// Custom error class
export class AppError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
    this.name = 'AppError';
  }
}