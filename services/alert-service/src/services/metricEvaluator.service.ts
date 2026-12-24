import crypto from 'crypto';
import { Db, MongoClient } from 'mongodb';

import { AlertRule } from '../infra/alertConfig.repository';
import {
  DeliveryLog,
  DeliveryStatus,
} from '../infra/alertDelivery.repository';
import {
  MetricAlertRule,
  MetricRuleRepository,
} from '../infra/metricRule.repository';
import { NotificationProvider } from '../providers/provider.interface';
import { AlertPayload } from '../schemas/alert.schema';
import { errorMessage } from '../utils/errorMessage';
import { DedupService } from './dedup.service';
import { ResolveDestination } from './destinationResolver.service';

export type EvaluationSummary = {
  evaluated: number;
  triggered: number;
};

const METRIC_LABELS: Record<string, string> = {
  quality_score: 'quality score',
  record_count: 'records',
  anomaly_count: 'anomalies',
  no_events: 'no events',
};

function clampScore(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Evaluates metric alert rules against pipeline data in MongoDB and sends
 * alerts through each rule's own channel and destination.
 *
 * Metrics (all for the rule's time window):
 *   quality_score  latest composite quality score, 0-100
 *   record_count   total records in quality reports
 *   anomaly_count  anomalies detected
 *   no_events      fires when no quality report arrived in the window
 */
export class MetricEvaluatorService {
  private readonly rules: MetricRuleRepository;
  private readonly deliveryLog: DeliveryLog;
  private readonly dedup: DedupService;
  private readonly providerFor: (channel: AlertRule['channel']) => NotificationProvider;
  private readonly mongoUri: string;
  private readonly mongoDbName: string;
  private readonly resolveDestination: ResolveDestination;
  private client: MongoClient | null = null;

  constructor(
    rules: MetricRuleRepository,
    deliveryLog: DeliveryLog,
    dedup: DedupService,
    providerFor: (channel: AlertRule['channel']) => NotificationProvider,
    mongoUri: string,
    mongoDbName: string,
    resolveDestination?: ResolveDestination
  ) {
    this.rules = rules;
    this.deliveryLog = deliveryLog;
    this.dedup = dedup;
    this.providerFor = providerFor;
    this.mongoUri = mongoUri;
    this.mongoDbName = mongoDbName;
    this.resolveDestination =
      resolveDestination ?? (async (rule) => (rule.destination ?? '').trim());
  }

  private async getDb(): Promise<Db | null> {
    try {
      if (!this.client) {
        this.client = new MongoClient(this.mongoUri, { serverSelectionTimeoutMS: 5000 });
        await this.client.connect();
      }
      return this.client.db(this.mongoDbName);
    } catch (error) {
      try {
        await this.client?.close();
      } catch {
        // ignore close errors
      }
      this.client = null;
      console.error('Metric rules: MongoDB is not reachable', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async close(): Promise<void> {
    if (this.client) {
      await this.client.close().catch(() => undefined);
      this.client = null;
    }
  }

  private async candidateSources(rule: MetricAlertRule, db: Db): Promise<string[]> {
    if (rule.pipeline) {
      return [rule.pipeline];
    }
    const sources = await db.collection('quality_reports').distinct('source_id');
    return sources.filter((item): item is string => typeof item === 'string' && item.length > 0);
  }

  /**
   * Return the metric value for one pipeline, or null when the metric has no
   * data in the window (for example quality_score before the first report).
   */
  private async metricValue(
    rule: MetricAlertRule,
    source: string,
    db: Db
  ): Promise<{ value: number; extra?: Record<string, number> } | null> {
    const sinceIso = new Date(Date.now() - rule.windowMinutes * 60_000).toISOString();

    if (rule.metric === 'quality_score') {
      const latest = await db
        .collection('quality_reports')
        .find({ source_id: source, scored_at: { $gte: sinceIso } })
        .sort({ scored_at: -1 })
        .limit(1)
        .toArray();
      if (latest.length === 0) return null;
      const score = Number(latest[0].composite_score);
      if (!Number.isFinite(score)) return null;
      return { value: round2(score <= 1 ? score * 100 : score) };
    }

    if (rule.metric === 'record_count') {
      const rows = await db
        .collection('quality_reports')
        .aggregate([
          { $match: { source_id: source, scored_at: { $gte: sinceIso } } },
          { $group: { _id: null, total: { $sum: { $ifNull: ['$record_count', 0] } } } },
        ])
        .toArray();
      return { value: Number(rows[0]?.total ?? 0) };
    }

    if (rule.metric === 'anomaly_count') {
      const count = await db.collection('anomalies').countDocuments({
        sourceId: source,
        detectedAt: { $gte: sinceIso },
      });
      return { value: count };
    }

    if (rule.metric === 'no_events') {
      const count = await db.collection('quality_reports').countDocuments({
        source_id: source,
        scored_at: { $gte: sinceIso },
      });
      return { value: count };
    }

    return null;
  }

  private buildAlert(rule: MetricAlertRule, source: string, value: number): AlertPayload {
    const label = METRIC_LABELS[rule.metric] ?? rule.metric;
    const windowText = `${rule.windowMinutes} min`;
    const summary =
      rule.metric === 'no_events'
        ? `Metric alert "${rule.name}" fired for ${source}: no events received in the last ${windowText}.`
        : `Metric alert "${rule.name}" fired for ${source}: ${label} is ${value} (${label} ${
            rule.comparator === 'lt' ? 'below' : 'above'
          } ${rule.threshold} in ${windowText}).`;

    return {
      event_id: `metric-${crypto.randomUUID()}`,
      source_id: source,
      pipeline_id: source,
      detected_at: new Date().toISOString(),
      anomaly_types: [`metric_${rule.metric}`],
      severity: rule.severity.toLowerCase() as AlertPayload['severity'],
      summary,
      quality_score:
        rule.metric === 'quality_score' ? clampScore(value / 100) : 0,
      record_count: Math.max(
        0,
        Math.round(rule.metric === 'record_count' ? value : 0)
      ),
    };
  }

  private async record(
    alert: AlertPayload,
    rule: MetricAlertRule,
    status: DeliveryStatus,
    error?: string,
    destination?: string
  ): Promise<void> {
    try {
      await this.deliveryLog.record({
        ruleId: rule.id,
        ruleName: rule.name,
        channel: rule.channel,
        destination: destination ?? rule.destination,
        alertId: alert.event_id,
        sourceId: alert.source_id,
        pipelineId: alert.pipeline_id,
        severity: alert.severity.toUpperCase(),
        anomalyTypes: alert.anomaly_types,
        summary: alert.summary,
        qualityScore: alert.quality_score,
        status,
        error: error ?? null,
      });
    } catch {
      // Delivery logging must not block alerts.
    }
  }

  private async fire(rule: MetricAlertRule, source: string, value: number): Promise<boolean> {
    const alert = this.buildAlert(rule, source, value);
    const dedup = await this.dedup.check(alert, `metric:${rule.id}`);
    if (!dedup.allow) {
      await this.record(alert, rule, 'SUPPRESSED');
      return false;
    }

    try {
      const destination = await this.resolveDestination(rule);
      const provider = this.providerFor(rule.channel);
      const sent = await provider.send(alert, destination);
      if (!sent) {
        await this.record(alert, rule, 'FAILED', 'Provider returned false', destination);
        return false;
      }
      await this.dedup.markSent(`metric:${rule.id}`, dedup.signature, rule.cooldownMinutes * 60);
      await this.record(alert, rule, 'SENT', undefined, destination);
      console.log('Metric alert sent', {
        rule: rule.name,
        source,
        metric: rule.metric,
        value,
      });
      return true;
    } catch (error) {
      const message = errorMessage(error);
      await this.record(alert, rule, 'FAILED', message);
      console.error('Metric alert delivery failed', { rule: rule.name, source, error: message });
      return false;
    }
  }

  private async evaluateRule(rule: MetricAlertRule, db: Db): Promise<number> {
    let triggered = 0;
    const sources = await this.candidateSources(rule, db);
    for (const source of sources) {
      const result = await this.metricValue(rule, source, db);
      if (!result) continue;
      const value = result.value;

      let isTriggered: boolean;
      if (rule.metric === 'no_events') {
        isTriggered = value === 0;
      } else if (rule.comparator === 'gt') {
        isTriggered = value > rule.threshold;
      } else {
        isTriggered = value < rule.threshold;
      }

      if (isTriggered && (await this.fire(rule, source, value))) {
        triggered += 1;
      }
    }
    return triggered;
  }

  async evaluateAll(): Promise<EvaluationSummary> {
    const rules = await this.rules.listActiveRules();
    if (rules.length === 0) {
      return { evaluated: 0, triggered: 0 };
    }
    const db = await this.getDb();
    if (!db) {
      return { evaluated: 0, triggered: 0 };
    }

    let triggered = 0;
    for (const rule of rules) {
      try {
        triggered += await this.evaluateRule(rule, db);
      } catch (error) {
        console.error('Metric rule evaluation failed', {
          rule: rule.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return { evaluated: rules.length, triggered };
  }

  /**
   * Send one sample alert through a single metric rule. Skips the threshold
   * check and the cooldown so the user can test the destination.
   */
  async sendTest(
    rule: MetricAlertRule
  ): Promise<{ ok: boolean; error?: string; destination?: string }> {
    const source = rule.pipeline || 'test-pipeline';
    const alert: AlertPayload = {
      event_id: `test-metric-${crypto.randomUUID()}`,
      source_id: source,
      pipeline_id: source,
      detected_at: new Date().toISOString(),
      anomaly_types: [`metric_${rule.metric}`],
      severity: rule.severity.toLowerCase() as AlertPayload['severity'],
      summary: `Test metric alert from DataSonar rule "${rule.name}". No real threshold was crossed.`,
      quality_score: 0.5,
      record_count: 100,
    };

    try {
      const destination = await this.resolveDestination(rule);
      const provider = this.providerFor(rule.channel);
      const sent = await provider.send(alert, destination);
      if (!sent) {
        await this.record(alert, rule, 'FAILED', 'Provider returned false', destination);
        return { ok: false, error: 'Provider returned false' };
      }
      await this.record(alert, rule, 'SENT', undefined, destination);
      return { ok: true, destination };
    } catch (error) {
      const message = errorMessage(error);
      await this.record(alert, rule, 'FAILED', message);
      return { ok: false, error: message };
    }
  }
}
