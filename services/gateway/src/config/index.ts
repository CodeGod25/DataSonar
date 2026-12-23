import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const INSECURE_SECRETS = new Set([
  'dev-secret-change-in-production',
  'your-super-secret-jwt-key-change-this-in-production',
  'change-me-in-production',
  'datasonar-internal-token',
  'datasonar-internal-alert-token',
]);

const secretFromEnv = (name: string, fallback: string): string => {
  const value = process.env[name] || fallback;
  if (nodeEnv === 'production') {
    if (!process.env[name] || INSECURE_SECRETS.has(value) || value.length < 16) {
      throw new Error(
        `${name} must be set to a strong value in production (16+ characters, not a default placeholder).`
      );
    }
  }
  return value;
};

export const config = {
  service: {
    name: 'datasonar-gateway',
    port: parseInt(process.env.GATEWAY_PORT || '3000', 10),
    env: nodeEnv,
  },
  database: {
    url: process.env.DATABASE_URL || 'postgresql://datasonar:datasonar_secret@localhost:5432/datasonar',
  },
  jwt: {
    secret: secretFromEnv('JWT_SECRET', 'dev-secret-change-in-production'),
    expiresIn: process.env.JWT_EXPIRY || '24h',
    refreshExpiresIn: '7d',
  },
  bcrypt: {
    saltRounds: 12,
  },
  auth: {
    // When false, new accounts are verified at once. The local Docker stack
    // sets this to false so a new PC works without a mail inbox. Default: true.
    emailVerificationRequired: !['0', 'false', 'no', 'off'].includes(
      String(process.env.EMAIL_VERIFICATION_REQUIRED ?? 'true').toLowerCase()
    ),
  },
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // requests per window
  },
  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  },
  logging: {
    // Winston levels are lowercase; compose files commonly pass INFO or DEBUG.
    level: (process.env.LOG_LEVEL || 'info').toLowerCase(),
  },
  services: {
    ingestion: process.env.INGESTION_SERVICE_URL || 'http://localhost:3001',
    qualityEngine: process.env.QUALITY_ENGINE_URL || 'http://localhost:8000',
    anomalyDetector: process.env.ANOMALY_DETECTOR_URL || 'http://localhost:8001',
    alertService: process.env.ALERT_SERVICE_URL || 'http://localhost:8003',
  },
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '1025', 10),
    // true for implicit TLS (usually port 465). Port 587 uses STARTTLS with secure=false.
    secure: ['1', 'true', 'yes', 'on'].includes(
      String(process.env.SMTP_SECURE || 'false').toLowerCase()
    ),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'no-reply@datasonar.local',
  },
  internal: {
    apiToken: secretFromEnv('INTERNAL_API_TOKEN', 'datasonar-internal-token'),
    alertServiceToken:
      nodeEnv === 'production'
        ? secretFromEnv('ALERT_SERVICE_TOKEN', '')
        : process.env.ALERT_SERVICE_TOKEN || '',
  },
  retention: {
    auditDays: parseInt(process.env.AUDIT_RETENTION_DAYS || '90', 10),
  },
} as const;