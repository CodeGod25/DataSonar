import nodemailer from 'nodemailer';
import { config } from '../config';
import { logger } from './logger';

/**
 * Send a password reset email through the configured SMTP server.
 * Locally this is Mailpit, so the message appears at http://localhost:8025.
 */
export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<boolean> {
  if (!config.smtp.host) {
    logger.warn('SMTP_HOST is not set. Password reset email was not sent.', { to });
    return false;
  }

  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: false,
    auth: config.smtp.user
      ? { user: config.smtp.user, pass: config.smtp.pass }
      : undefined,
  });

  await transport.sendMail({
    from: config.smtp.from,
    to,
    subject: 'Reset your DataSonar password',
    text: [
      'We received a request to reset your DataSonar password.',
      '',
      `Open this link to set a new password (valid for 15 minutes):`,
      resetUrl,
      '',
      'If you did not ask for this, ignore this email.',
    ].join('\n'),
    html: `
      <p>We received a request to reset your DataSonar password.</p>
      <p>Open this link to set a new password (valid for 15 minutes):</p>
      <p><a href="${resetUrl}">${resetUrl}</a></p>
      <p>If you did not ask for this, ignore this email.</p>
    `,
  });

  return true;
}
