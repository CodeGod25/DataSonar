import dotenv from 'dotenv';

dotenv.config();

export type AppConfig = {
  serviceName: string;
  port: number;
  databaseUrl: string;
  rabbitmqUrl: string;
  rabbitmqExchange: string;
  rabbitmqRoutingKey: string;
  rabbitmqQueueAlerts: string;
  rabbitmqDlq: string;
  redisHost: string;
  redisPort: number;
  redisPassword?: string;
  dedupTtlSeconds: number;
  slackWebhookUrl?: string;
  smtpConnString?: string;
  smtpFrom?: string;
  webhookUrl?: string;
  serviceToken?: string;
  deliveryRetentionDays: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  mongodbUri: string;
  mongodbDbName: string;
  metricRulesEnabled: boolean;
  metricRulesIntervalMs: number;
};

const nodeEnv = process.env.NODE_ENV ?? 'development';
const INSECURE_SECRETS = new Set([
  'change-me-in-production',
  'datasonar-internal-alert-token',
  'datasonar-internal-token',
]);

const serviceToken = process.env.ALERT_SERVICE_TOKEN;
if (
  nodeEnv === 'production' &&
  (!serviceToken || INSECURE_SECRETS.has(serviceToken) || serviceToken.length < 16)
) {
  throw new Error(
    'ALERT_SERVICE_TOKEN must be set to a strong value in production (16+ characters, not a default placeholder).'
  );
}

const required = (value: string | undefined, key: string): string => {
  if (!value) {
    throw new Error(`Missing required env var: ${key}`);
  }
  return value;
};

export const config: AppConfig = {
  serviceName: process.env.SERVICE_NAME ?? 'datasonar-alert-service',
  port: Number(process.env.SERVICE_PORT ?? 8003),
  databaseUrl: required(process.env.DATABASE_URL, 'DATABASE_URL'),
  rabbitmqUrl: required(process.env.RABBITMQ_URL, 'RABBITMQ_URL'),
  rabbitmqExchange: process.env.RABBITMQ_EXCHANGE ?? 'alerts.exchange',
  rabbitmqRoutingKey: process.env.RABBITMQ_ROUTING_KEY ?? 'alert.anomaly.detected',
  rabbitmqQueueAlerts: process.env.RABBITMQ_QUEUE_ALERTS ?? 'alerts.anomaly.queue',
  rabbitmqDlq: process.env.RABBITMQ_DLQ ?? 'alerts.anomaly.dlq',
  redisHost: process.env.REDIS_HOST ?? 'localhost',
  redisPort: Number(process.env.REDIS_PORT ?? 6379),
  redisPassword: process.env.REDIS_PASSWORD,
  dedupTtlSeconds: Number(process.env.DEDUP_TTL_SECONDS ?? 900),
  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL,
  smtpConnString: process.env.SMTP_CONN_STRING,
  smtpFrom: process.env.SMTP_FROM,
  webhookUrl: process.env.WEBHOOK_URL,
  serviceToken,
  deliveryRetentionDays: Number(process.env.DELIVERY_RETENTION_DAYS ?? 30),
  maxRetries: Number(process.env.ALERT_MAX_RETRIES ?? 3),
  retryBaseDelayMs: Number(process.env.ALERT_RETRY_DELAY_MS ?? 2000),
  mongodbUri:
    process.env.MONGODB_URI ??
    'mongodb://datasonar:datasonar_secret@localhost:27018/datasonar?authSource=admin',
  mongodbDbName: process.env.MONGODB_DB_NAME ?? 'datasonar',
  metricRulesEnabled: ['1', 'true', 'yes', 'on'].includes(
    String(process.env.METRIC_RULES_ENABLED ?? 'true').toLowerCase()
  ),
  metricRulesIntervalMs: Math.max(5000, Number(process.env.METRIC_RULES_INTERVAL_MS ?? 60000)),
};
