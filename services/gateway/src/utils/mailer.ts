import nodemailer from 'nodemailer';
import { config } from '../config';
import { logger } from './logger';

interface MailContent {
  to: string;
  subject: string;
  text: string;
  html: string;
}

async function sendEmail(content: MailContent): Promise<boolean> {
  if (!config.smtp.host) {
    logger.warn('SMTP_HOST is not set. Email was not sent.', { to: content.to });
    return false;
  }

  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: config.smtp.user
      ? { user: config.smtp.user, pass: config.smtp.pass }
      : undefined,
  });

  await transport.sendMail({
    from: config.smtp.from,
    to: content.to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });

  return true;
}

/**
 * Send a password reset email through the configured SMTP server.
 * Locally this is Mailpit, so the message appears at http://localhost:8025.
 */
export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<boolean> {
  return sendEmail({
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
}

/**
 * Send an email verification link. The link works for 24 hours.
 */
export async function sendVerificationEmail(to: string, verifyUrl: string): Promise<boolean> {
  return sendEmail({
    to,
    subject: 'Verify your DataSonar email',
    text: [
      'Welcome to DataSonar.',
      '',
      'Open this link to verify your email (valid for 24 hours):',
      verifyUrl,
      '',
      'If you did not create this account, ignore this email.',
    ].join('\n'),
    html: `
      <p>Welcome to DataSonar.</p>
      <p>Open this link to verify your email (valid for 24 hours):</p>
      <p><a href="${verifyUrl}">${verifyUrl}</a></p>
      <p>If you did not create this account, ignore this email.</p>
    `,
  });
}
