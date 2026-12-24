import crypto from 'crypto';

import { AlertRule } from './infra/alertConfig.repository';
import {
  DeliveryLog,
  DeliveryRecordInput,
  DeliveryStatus,
} from './infra/alertDelivery.repository';
import { NotificationProvider } from './providers/provider.interface';
import { alertSchema, AlertPayload } from './schemas/alert.schema';
import { DedupService } from './services/dedup.service';
import { ResolveDestination } from './services/destinationResolver.service';
import { ruleMatchesAlert } from './services/ruleMatcher.service';
import { errorMessage } from './utils/errorMessage';

export interface AlertRuleSource {
  listActiveRules(): Promise<AlertRule[]>;
}

export type ProcessResult = {
  ok: boolean;
  requeue: boolean;
  reason?: string;
  delivered?: number;
  suppressed?: number;
  failed?: number;
};

export type TestAlertResult = {
  ok: boolean;
  error?: string;
  destination?: string;
};

const SEVERITIES: Array<AlertPayload['severity']> = ['low', 'medium', 'high', 'critical'];

export class MessageProcessor {
  private readonly dedupService: DedupService;
  private readonly ruleSource: AlertRuleSource;
  private readonly providerFor: (channel: AlertRule['channel']) => NotificationProvider;
  private readonly deliveryLog?: DeliveryLog;
  private readonly resolveDestination: ResolveDestination;

  constructor(
    dedupService: DedupService,
    ruleSource: AlertRuleSource,
    providerFor: (channel: AlertRule['channel']) => NotificationProvider,
    deliveryLog?: DeliveryLog,
    resolveDestination?: ResolveDestination
  ) {
    this.dedupService = dedupService;
    this.ruleSource = ruleSource;
    this.providerFor = providerFor;
    this.deliveryLog = deliveryLog;
    this.resolveDestination =
      resolveDestination ?? (async (rule) => (rule.destination ?? '').trim());
  }

  private async record(
    alert: AlertPayload,
    rule: AlertRule,
    status: DeliveryStatus,
    error?: string,
    destination?: string
  ): Promise<void> {
    if (!this.deliveryLog) {
      return;
    }
    const entry: DeliveryRecordInput = {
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
    };
    try {
      await this.deliveryLog.record(entry);
    } catch {
      // Delivery logging must not block alert delivery.
    }
  }

  /**
   * Send one sample alert through a single rule. Skips the rule filters and
   * the dedup cooldown so the user can check the destination at any time.
   */
  async sendTestAlert(rule: AlertRule): Promise<TestAlertResult> {
    const firstSeverity = (rule.severityFilter[0] ?? 'high').toLowerCase();
    const severity = SEVERITIES.find((item) => item === firstSeverity) ?? 'high';
    const source = rule.sourceFilter[0] ?? 'test-pipeline';
    const alert: AlertPayload = {
      event_id: `test-${crypto.randomUUID()}`,
      source_id: source,
      pipeline_id: source,
      detected_at: new Date().toISOString(),
      anomaly_types: ['test_alert'],
      severity,
      summary: `Test alert from DataSonar rule "${rule.name}". No real anomaly occurred.`,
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

  async processRaw(payload: unknown): Promise<ProcessResult> {
    const parsed = alertSchema.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, requeue: false, reason: 'invalid_schema' };
    }

    const alert = parsed.data;

    let rules: AlertRule[];
    try {
      rules = await this.ruleSource.listActiveRules();
    } catch {
      return { ok: false, requeue: true, reason: 'rule_source_error' };
    }

    const matchingRules = rules.filter((rule) => ruleMatchesAlert(rule, alert));
    if (matchingRules.length === 0) {
      return {
        ok: true,
        requeue: false,
        reason: 'no_matching_rules',
        delivered: 0,
        suppressed: 0,
        failed: 0,
      };
    }

    let delivered = 0;
    let suppressed = 0;
    let failed = 0;

    for (const rule of matchingRules) {
      const dedup = await this.dedupService.check(alert, rule.id);
      if (!dedup.allow) {
        suppressed += 1;
        await this.record(alert, rule, 'SUPPRESSED');
        continue;
      }

      try {
        const destination = await this.resolveDestination(rule);
        const provider = this.providerFor(rule.channel);
        const sent = await provider.send(alert, destination);
        if (!sent) {
          failed += 1;
          await this.record(alert, rule, 'FAILED', 'Provider returned false', destination);
          continue;
        }
        await this.dedupService.markSent(
          rule.id,
          dedup.signature,
          rule.cooldownMinutes * 60
        );
        delivered += 1;
        await this.record(alert, rule, 'SENT', undefined, destination);
      } catch (error) {
        failed += 1;
        const message = errorMessage(error);
        await this.record(alert, rule, 'FAILED', message);
      }
    }

    if (failed > 0) {
      // Retry so failed rules can send. Rules already sent are deduplicated on retry.
      return {
        ok: delivered > 0,
        requeue: true,
        reason: 'delivery_failed',
        delivered,
        suppressed,
        failed,
      };
    }

    return { ok: true, requeue: false, delivered, suppressed, failed: 0 };
  }
}
