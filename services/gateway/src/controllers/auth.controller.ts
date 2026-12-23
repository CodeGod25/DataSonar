import { Request, Response } from 'express';
import { AuthService, AppError } from '../services/auth.service';
import { logger } from '../utils/logger';

const authService = new AuthService();

export class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  async register(req: Request, res: Response): Promise<void> {
    try {
      const result = await authService.register(req.body);

      res.status(201).json({
        status: 'success',
        message: 'Account created. Check your email to verify it before you sign in.',
        data: {
          user: result.user,
          verificationSent: result.verificationSent,
        },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          status: 'error',
          message: error.message,
        });
        return;
      }

      logger.error('Registration failed', { error });
      res.status(500).json({
        status: 'error',
        message: 'Registration failed',
      });
    }
  }

  /**
   * POST /api/v1/auth/login
   */
  async login(req: Request, res: Response): Promise<void> {
    try {
      const result = await authService.login(
        req.body,
        req.ip,
        req.headers['user-agent']
      );

      res.status(200).json({
        status: 'success',
        message: 'Login successful',
        data: {
          user: result.user,
          tokens: result.tokens,
        },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          status: 'error',
          message: error.message,
        });
        return;
      }

      logger.error('Login failed', { error });
      res.status(500).json({
        status: 'error',
        message: 'Login failed',
      });
    }
  }

  /**
   * GET /api/v1/auth/profile
   */
  async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const user = await authService.getProfile(req.user!.userId);

      res.status(200).json({
        status: 'success',
        data: { user },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          status: 'error',
          message: error.message,
        });
        return;
      }

      logger.error('Get profile failed', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to fetch profile',
      });
    }
  }

  /**
   * PATCH /api/v1/auth/profile
   */
  async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const result = await authService.updateProfile(req.user!.userId, req.body);

      let message = 'Profile updated';
      if (result.verificationSent) {
        message =
          'Profile updated. Open the verification link sent to your new email before you sign in again.';
      } else if (!result.user.emailVerified) {
        message =
          'Profile updated. Open the verification link sent to your new email before you sign in again.';
      }

      res.status(200).json({
        status: 'success',
        message,
        data: { user: result.user, verificationSent: result.verificationSent },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          status: 'error',
          message: error.message,
        });
        return;
      }

      logger.error('Update profile failed', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to update profile',
      });
    }
  }

  /**
   * POST /api/v1/auth/refresh
   * Exchange a refresh token for a new access token.
   */
  async refresh(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        res.status(400).json({ status: 'error', message: 'Refresh token is required' });
        return;
      }

      const tokens = await authService.refreshTokens(refreshToken);

      res.status(200).json({
        status: 'success',
        message: 'Token refreshed successfully',
        data: { tokens },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Token refresh failed', { error });
      res.status(401).json({ status: 'error', message: 'Invalid or expired refresh token' });
    }
  }

  /**
   * POST /api/v1/auth/verify-email
   */
  async verifyEmail(req: Request, res: Response): Promise<void> {
    try {
      await authService.verifyEmail(req.body.token);
      res.status(200).json({
        status: 'success',
        message: 'Email verified. You can sign in now.',
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Email verification failed', { error });
      res.status(500).json({ status: 'error', message: 'Could not verify the email' });
    }
  }

  /**
   * POST /api/v1/auth/resend-verification
   */
  async resendVerification(req: Request, res: Response): Promise<void> {
    try {
      await authService.resendVerification(req.body.email);
      res.status(200).json({
        status: 'success',
        message: 'If this email needs verification, a new link is on its way.',
      });
    } catch (error) {
      logger.error('Resend verification failed', { error });
      res.status(500).json({ status: 'error', message: 'Could not send the verification email' });
    }
  }

  /**
   * POST /api/v1/auth/forgot-password
   */
  async forgotPassword(req: Request, res: Response): Promise<void> {
    try {
      await authService.requestPasswordReset(req.body.email);
      res.status(200).json({
        status: 'success',
        message: 'If this email is registered, a reset link is on its way.',
      });
    } catch (error) {
      logger.error('Forgot password failed', { error });
      res.status(500).json({ status: 'error', message: 'Could not start password reset' });
    }
  }

  /**
   * POST /api/v1/auth/reset-password
   */
  async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      await authService.resetPassword(req.body.token, req.body.newPassword);
      res.status(200).json({ status: 'success', message: 'Password reset successful' });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({ status: 'error', message: error.message });
        return;
      }
      logger.error('Reset password failed', { error });
      res.status(500).json({ status: 'error', message: 'Could not reset password' });
    }
  }

  /**
   * POST /api/v1/auth/change-password
   */
  async changePassword(req: Request, res: Response): Promise<void> {
    try {
      await authService.changePassword(
        req.user!.userId,
        req.body.currentPassword,
        req.body.newPassword
      );

      res.status(200).json({
        status: 'success',
        message: 'Password changed successfully',
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json({
          status: 'error',
          message: error.message,
        });
        return;
      }

      logger.error('Change password failed', { error });
      res.status(500).json({
        status: 'error',
        message: 'Failed to change password',
      });
    }
  }
}