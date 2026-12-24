import crypto from 'crypto';
import express from 'express';

import { config } from './config';
import { AlertConfigRepository, AlertRule } from './infra/alertConfig.repository';
import { AlertDeliveryRepository } from './infra/alertDelivery.repository';
import { MetricRuleRepository } from './infra/metricRule.repository';
import { RabbitMQConsumer } from './infra/rabbitmq.consumer';
import { RedisClient } from './infra/redis.client';
import { UserDirectory } from './infra/userDirectory';
import { MessageProcessor } from './processor';
import { EmailProvider } from './providers/email.provider';
import { NotificationProvider } from './providers/provider.interface';
import { SlackProvider } from './providers/slack.provider';
import { WebhookProvider } from './providers/webhook.provider';
import { DedupService } from './services/dedup.service';
import { DestinationResolver } from './services/destinationResolver.service';
import { MetricEvaluatorService } from './services/metricEvaluator.service';
import { errorMessage } from './utils/errorMessage';
import { MetricsRegistry, metricsHandler, metricsMiddleware } from './utils/metrics';

const app = express();
const metrics = new MetricsRegistry(config.serviceName);
app.use(express.json());
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsHandler(metrics));

// When ALERT_SERVICE_TOKEN is set, API routes require the shared header.
app.use('/api/v1', (req, res, next) => {
  if (!config.serviceToken) {
    next();
    return;
  }
  const token = req.headers['x-alert-service-token'];
  if (!token || token !== config.serviceToken) {
    res.status(401).json({ status: 'error', message: 'Unauthorized' });
    return;
  }
  next();
});

const redisClient = new RedisClient({
  host: config.redisHost,
  port: config.redisPort,
  password: config.redisPassword,
});

const rabbitConsumer = new RabbitMQConsumer({
  url: config.rabbitmqUrl,
  queue: config.rabbitmqQueueAlerts,
  dlq: config.rabbitmqDlq,
  exchange: config.rabbitmqExchange,
  routingKey: config.rabbitmqRoutingKey,
});

const alertConfigRepository = new AlertConfigRepository(config.databaseUrl);
const alertDeliveryRepository = new AlertDeliveryRepository(config.databaseUrl);
const userDirectory = new UserDirectory(config.databaseUrl);
const destinationResolver = new DestinationResolver(userDirectory);
const dedupService = new DedupService(redisClient, config.dedupTtlSeconds);

const slackProvider = new SlackProvider(config.slackWebhookUrl);
const emailProvider = new EmailProvider({
  smtpConnString: config.smtpConnString,
  from: config.smtpFrom,
});
const webhookProvider = new WebhookProvider();

const providerFor = (channel: AlertRule['channel']): NotificationProvider => {
  if (channel === 'EMAIL') {
    return emailProvider;
  }
  if (channel === 'SLACK') {
    return slackProvider;
  }
  return webhookProvider;
};

const processor = new MessageProcessor(
  dedupService,
  alertConfigRepository,
  providerFor,
  alertDeliveryRepository,
  (rule) => destinationResolver.resolve(rule)
);

const metricRuleRepository = new MetricRuleRepository(config.databaseUrl);
const metricEvaluator = new MetricEvaluatorService(
  metricRuleRepository,
  alertDeliveryRepository,
  dedupService,
  providerFor,
  config.mongodbUri,
  config.mongodbDbName,
  (rule) => destinationResolver.resolve(rule)
);

app.get('/health', async (_req, res) => {
  const redisHealthy = await redisClient.healthcheck();
  const rabbitHealthy = await rabbitConsumer.isHealthy();
  const postgresHealthy = await alertConfigRepository.healthcheck();

  res.status(redisHealthy && rabbitHealthy && postgresHealthy ? 200 : 503).json({
    status: redisHealthy && rabbitHealthy && postgresHealthy ? 'ok' : 'degraded',
    checks: {
      redis: redisHealthy,
      rabbitmq: rabbitHealthy,
      postgres: postgresHealthy,
    },
  });
});

app.get('/api/v1/deliveries', async (req, res) => {
  const rawLimit = Number(req.query.limit ?? 50);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(200, Math.max(1, Math.round(rawLimit)))
    : 50;
  const rawOffset = Number(req.query.offset ?? 0);
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.round(rawOffset)) : 0;

  const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
  const status = ['SENT', 'FAILED', 'SUPPRESSED'].includes(rawStatus)
    ? (rawStatus as 'SENT' | 'FAILED' | 'SUPPRESSED')
    : undefined;
  const rawChannel = typeof req.query.channel === 'string' ? req.query.channel.toUpperCase() : '';
  const channel = ['EMAIL', 'SLACK', 'WEBHOOK'].includes(rawChannel) ? rawChannel : undefined;

  try {
    const result = await alertDeliveryRepository.list({ limit, offset, status, channel });
    res.status(200).json({
      status: 'success',
      data: { deliveries: result.deliveries, total: result.total, limit, offset },
    });
  } catch (error) {
    console.error('Failed to list alert deliveries', error);
    res.status(500).json({ status: 'error', message: 'Failed to load alert deliveries' });
  }
});

app.post('/api/v1/deliveries/:id/resend', async (req, res) => {
  const id = String(req.params.id ?? '');
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    res.status(400).json({ status: 'error', message: 'Invalid delivery id' });
    return;
  }

  try {
    const delivery = await alertDeliveryRepository.getById(id);
    if (!delivery) {
      res.status(404).json({ status: 'error', message: 'Delivery not found' });
      return;
    }
    if (delivery.status === 'SENT') {
      res.status(400).json({ status: 'error', message: 'This alert was already sent.' });
      return;
    }

    const rawSeverity = String(delivery.severity ?? 'high').toLowerCase();
    const severity = ['low', 'medium', 'high', 'critical'].includes(rawSeverity)
      ? (rawSeverity as 'low' | 'medium' | 'high' | 'critical')
      : 'high';
    const source = delivery.sourceId || delivery.pipelineId || 'unknown-source';
    const alert = {
      event_id: delivery.alertId || `resend-${crypto.randomUUID()}`,
      source_id: source,
      pipeline_id: delivery.pipelineId || source,
      detected_at: new Date().toISOString(),
      anomaly_types:
        delivery.anomalyTypes.length > 0 ? delivery.anomalyTypes : ['alert'],
      severity,
      summary: delivery.summary || `Resent alert from rule "${delivery.ruleName}"`,
      quality_score: delivery.qualityScore ?? 0,
      record_count: 0,
    };

    const entry = {
      ruleId: delivery.ruleId,
      ruleName: delivery.ruleName,
      channel: delivery.channel,
      destination: delivery.destination,
      alertId: delivery.alertId,
      sourceId: delivery.sourceId,
      pipelineId: delivery.pipelineId,
      severity: severity.toUpperCase(),
      anomalyTypes: alert.anomaly_types,
      summary: alert.summary,
      qualityScore: alert.quality_score,
    };

    try {
      const provider = providerFor(delivery.channel as 'EMAIL' | 'SLACK' | 'WEBHOOK');
      const sent = await provider.send(alert, delivery.destination);
      if (!sent) {
        await alertDeliveryRepository.record({ ...entry, status: 'FAILED', error: 'Provider returned false' });
        res.status(502).json({ status: 'error', message: 'Resend failed: provider returned false' });
        return;
      }
      await alertDeliveryRepository.record({ ...entry, status: 'SENT', error: null });
      res.status(200).json({
        status: 'success',
        message: 'Alert resent',
        data: { deliveryId: delivery.id, channel: delivery.channel },
      });
    } catch (error) {
      const message = errorMessage(error);
      await alertDeliveryRepository.record({ ...entry, status: 'FAILED', error: message });
      res.status(502).json({ status: 'error', message: `Resend failed: ${message}` });
    }
  } catch (error) {
    console.error('Failed to resend alert delivery', error);
    res.status(500).json({ status: 'error', message: 'Failed to resend alert' });
  }
});

app.post('/api/v1/rules/:id/test', async (req, res) => {
  const id = String(req.params.id ?? '');
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    res.status(400).json({ status: 'error', message: 'Invalid rule id' });
    return;
  }

  try {
    const rule = await alertConfigRepository.getRuleById(id);
    if (!rule) {
      res.status(404).json({ status: 'error', message: 'Alert rule not found' });
      return;
    }

    const result = await processor.sendTestAlert(rule);
    if (!result.ok) {
      res.status(502).json({
        status: 'error',
        message: result.error ?? 'Test alert failed',
        data: { ruleId: rule.id, channel: rule.channel },
      });
      return;
    }

    res.status(200).json({
      status: 'success',
      message: 'Test alert sent',
      data: { ruleId: rule.id, channel: rule.channel, destination: result.destination ?? rule.destination },
    });
  } catch (error) {
    console.error('Failed to send test alert', error);
    res.status(500).json({ status: 'error', message: 'Failed to send test alert' });
  }
});

app.post('/api/v1/alerts/test', async (req, res) => {
  const result = await processor.processRaw(req.body);
  if (result.ok && !result.requeue) {
    return res.status(200).json({ ok: true, result });
  }
  return res.status(result.requeue ? 502 : 400).json({ ok: false, result });
});

// Evaluate every active metric alert rule once now. Used by the scheduler and
// by operators for an immediate check.
app.post('/api/v1/metric-rules/evaluate', async (_req, res) => {
  try {
    const result = await metricEvaluator.evaluateAll();
    res.status(200).json({ status: 'success', data: result });
  } catch (error) {
    console.error('Metric rule evaluation failed', error);
    res.status(500).json({ status: 'error', message: 'Metric rule evaluation failed' });
  }
});

// Send one sample alert through a metric rule to check the destination.
app.post('/api/v1/metric-rules/:id/test', async (req, res) => {
  const id = String(req.params.id ?? '');
  try {
    const rule = await metricRuleRepository.getRuleById(id);
    if (!rule) {
      res.status(404).json({ status: 'error', message: 'Metric alert rule not found' });
      return;
    }
    const result = await metricEvaluator.sendTest(rule);
    if (!result.ok) {
      res.status(502).json({
        status: 'error',
        message: result.error ?? 'Test alert failed',
        data: { ruleId: rule.id, channel: rule.channel },
      });
      return;
    }
    res.status(200).json({
      status: 'success',
      message: 'Test alert sent',
      data: { ruleId: rule.id, channel: rule.channel, destination: result.destination ?? rule.destination },
    });
  } catch (error) {
    console.error('Failed to send metric rule test alert', error);
    res.status(500).json({ status: 'error', message: 'Failed to send test alert' });
  }
});

const start = async (): Promise<void> => {
  await redisClient.connect();
  await rabbitConsumer.connect();

  try {
    await alertDeliveryRepository.ensureSchema();
  } catch (error) {
    console.error('Could not prepare alert_deliveries table', error);
  }

  // Delete old delivery rows once per day.
  const runDeliveryCleanup = async () => {
    try {
      const deleted = await alertDeliveryRepository.deleteOlderThan(config.deliveryRetentionDays);
      if (deleted > 0) {
        console.log('Old alert deliveries deleted', { deleted, days: config.deliveryRetentionDays });
      }
    } catch (error) {
      console.error('Alert delivery cleanup failed', error);
    }
  };
  void runDeliveryCleanup();
  setInterval(runDeliveryCleanup, 24 * 60 * 60 * 1000).unref();

  // Evaluate metric alert rules on a fixed interval.
  if (config.metricRulesEnabled) {
    const runMetricEvaluation = async () => {
      try {
        const result = await metricEvaluator.evaluateAll();
        if (result.triggered > 0) {
          console.log('Metric rules evaluated', result);
        }
      } catch (error) {
        console.error('Metric rule evaluation failed', error);
      }
    };
    const firstEvaluation = setTimeout(() => {
      void runMetricEvaluation();
    }, 5000);
    firstEvaluation.unref();
    setInterval(() => {
      void runMetricEvaluation();
    }, config.metricRulesIntervalMs).unref();
  }

  await rabbitConsumer.consume(async (message, channel) => {
    const raw = message.content.toString('utf-8');
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      channel.nack(message, false, false);
      return;
    }

    const rawRetry = message.properties.headers?.['x-retry-count'];
    const retryCount = Number(Array.isArray(rawRetry) ? rawRetry[0] : rawRetry) || 0;

    const result = await processor.processRaw(payload);
    if (result.requeue) {
      if (retryCount >= config.maxRetries) {
        // Retries used up: route the message to the dead letter queue.
        channel.nack(message, false, false);
        return;
      }
      channel.ack(message);
      const delayMs = Math.min(config.retryBaseDelayMs * 2 ** retryCount, 60000);
      rabbitConsumer.scheduleRetry(message, delayMs, retryCount + 1);
      return;
    }
    if (result.ok) {
      channel.ack(message);
      return;
    }
    channel.nack(message, false, false);
  });

  app.listen(config.port, () => {
    console.log(`${config.serviceName} listening on ${config.port}`);
  });
};

const shutdown = async (): Promise<void> => {
  await rabbitConsumer.disconnect();
  await redisClient.disconnect();
  await metricEvaluator.close();
  await metricRuleRepository.close();
  await alertConfigRepository.close();
  await alertDeliveryRepository.close();
  await userDirectory.close();
};

process.on('SIGTERM', () => {
  shutdown().finally(() => process.exit(0));
});
process.on('SIGINT', () => {
  shutdown().finally(() => process.exit(0));
});

start().catch((error) => {
  console.error('Alert-service startup failed', error);
  process.exit(1);
});
