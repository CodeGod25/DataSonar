import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const INSECURE_SECRETS = new Set([
  'datasonar-internal-token',
  'change-me-in-production',
  'dev-secret-change-in-production',
]);

const internalToken = process.env.INTERNAL_API_TOKEN || 'datasonar-internal-token';
if (
  nodeEnv === 'production' &&
  (!process.env.INTERNAL_API_TOKEN || INSECURE_SECRETS.has(internalToken) || internalToken.length < 16)
) {
  throw new Error(
    'INTERNAL_API_TOKEN must be set to a strong value in production (16+ characters, not a default placeholder).'
  );
}

const requireApiKey = ['1', 'true', 'yes', 'on'].includes(
  String(process.env.INGESTION_REQUIRE_API_KEY || 'false').toLowerCase()
);
if (nodeEnv === 'production' && !requireApiKey) {
  throw new Error('INGESTION_REQUIRE_API_KEY must be true in production.');
}

export const config = {
  service: {
    name: 'datasonar-ingestion',
    port: parseInt(process.env.INGESTION_PORT || '3001', 10),
    env: nodeEnv,
  },
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    clientId: process.env.KAFKA_CLIENT_ID || 'datasonar-ingestion',
    groupId: 'datasonar-ingestion-group',
    topics: {
      rawEvents: 'datasonar.raw-events',
      deadLetter: 'datasonar.dead-letter',
    },
  },
  logging: {
    // Winston levels are lowercase; compose files commonly pass INFO or DEBUG.
    level: (process.env.LOG_LEVEL || 'info').toLowerCase(),
  },
  telemetry: {
    enabled: ['1', 'true', 'yes', 'on'].includes(
      String(process.env.INGESTION_TELEMETRY_ENABLED || 'true').toLowerCase()
    ),
    mongoUri:
      process.env.INGESTION_TELEMETRY_MONGODB_URI ||
      'mongodb://datasonar:datasonar_secret@localhost:27018/datasonar?authSource=admin',
    mongoDbName: process.env.INGESTION_TELEMETRY_MONGODB_DB_NAME || 'datasonar',
  },
  auth: {
    requireApiKey,
    gatewayUrl: process.env.GATEWAY_URL || 'http://localhost:3100',
    internalToken,
  },
  database: {
    url: process.env.DATABASE_URL || 'postgresql://datasonar:datasonar_secret@localhost:5432/datasonar',
  },
  connector: {
    enabled: ['1', 'true', 'yes', 'on'].includes(
      String(process.env.CONNECTOR_ENABLED || 'true').toLowerCase()
    ),
    tickMs: Math.max(5000, Number(process.env.CONNECTOR_TICK_MS || 15000)),
  },
  // Optional metrics configuration
  metrics: {
    enabled: ['1', 'true', 'yes', 'on'].includes(
      String(process.env.INGESTION_METRICS_ENABLED || 'true').toLowerCase()
    ),
  },
  preprocessing: {
    explainerEnabled: ['1', 'true', 'yes', 'on'].includes(
      String(process.env.INGESTION_PREPROCESSING_EXPLAINER_ENABLED || 'true').toLowerCase()
    ),
  },
} as const;