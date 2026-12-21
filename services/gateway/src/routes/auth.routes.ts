import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/auth.controller';
import { ApiKeyController } from '../controllers/apikey.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  RegisterSchema,
  LoginSchema,
  UpdateProfileSchema,
  ChangePasswordSchema,
  ForgotPasswordSchema,
  ResetPasswordSchema,
  VerifyEmailSchema,
  ResendVerificationSchema,
} from '../schemas/auth.schema';

const router = Router();
const authController = new AuthController();
const apiKeyController = new ApiKeyController();

// Brute-force limits. Successful sign-ins are not counted.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many sign-in attempts. Try again in 15 minutes.',
  },
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many new accounts from this address. Try again later.',
  },
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many password requests. Try again in 15 minutes.',
  },
});

// Public routes
router.post('/register', signupLimiter, validate(RegisterSchema), authController.register);
router.post('/login', loginLimiter, validate(LoginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/forgot-password', passwordLimiter, validate(ForgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', passwordLimiter, validate(ResetPasswordSchema), authController.resetPassword);
router.post('/verify-email', validate(VerifyEmailSchema), authController.verifyEmail);
router.post(
  '/resend-verification',
  passwordLimiter,
  validate(ResendVerificationSchema),
  authController.resendVerification
);

// Protected auth routes
router.get('/profile', authenticate, authController.getProfile);
router.patch('/profile', authenticate, validate(UpdateProfileSchema), authController.updateProfile);
router.post('/change-password', authenticate, validate(ChangePasswordSchema), authController.changePassword);

// API key management
router.post('/api-keys', authenticate, apiKeyController.create);
router.get('/api-keys', authenticate, apiKeyController.list);
router.post('/api-keys/:id/rotate', authenticate, apiKeyController.rotate);
router.delete('/api-keys/:id', authenticate, apiKeyController.revoke);

// Service-to-service key check (internal token required, not a user JWT)
router.post('/api-keys/verify', apiKeyController.verify);

export default router;
