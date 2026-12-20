import { AlertRule } from '../src/infra/alertConfig.repository';
import { DeliveryLog, DeliveryRecordInput } from '../src/infra/alertDelivery.repository';
import { AlertRuleSource, MessageProcessor } from '../src/processor';
import { DedupService } from '../src/services/dedup.service';

const alert = {
  event_id: 'evt-1',
  source_id: 'orders-stream',
  pipeline_id: 'orders-stream',
  detected_at: new Date().toISOString(),
  anomaly_types: ['quality_degradation'],
  severity: 'high' as const,
  summary: 'Quality drop',
  quality_score: 0.42,
  record_count: 120,
};

const rule: AlertRule = {
  id: 'rule-1',
  name: 'On-call',
  channel: 'EMAIL',
  destination: 'oncall@example.com',
  severityFilter: ['HIGH', 'CRITICAL'],
  sourceFilter: [],
  cooldownMinutes: 15,
};

function makeDedup(allow: boolean) {
  return {
    check: jest.fn(async () => ({ allow, signature: 'sig' })),
    markSent: jest.fn(async () => undefined),
  } as unknown as DedupService;
}

function makeLog() {
  const entries: DeliveryRecordInput[] = [];
  const log: DeliveryLog = {
    record: jest.fn(async (entry: DeliveryRecordInput) => {
      entries.push(entry);
    }),
  };
  return { entries, log };
}

describe('MessageProcessor delivery log', () => {
  it('records a SENT delivery after a successful send', async () => {
    const { entries, log } = makeLog();
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [rule]) };
    const processor = new MessageProcessor(
      makeDedup(true),
      ruleSource,
      () => ({ send: jest.fn(async () => true) }),
      log
    );

    const result = await processor.processRaw(alert);

    expect(result.delivered).toBe(1);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ruleId: 'rule-1',
      ruleName: 'On-call',
      channel: 'EMAIL',
      destination: 'oncall@example.com',
      alertId: 'evt-1',
      sourceId: 'orders-stream',
      severity: 'HIGH',
      status: 'SENT',
      error: null,
    });
  });

  it('records a SUPPRESSED delivery inside the cooldown', async () => {
    const { entries, log } = makeLog();
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [rule]) };
    const processor = new MessageProcessor(
      makeDedup(false),
      ruleSource,
      () => ({ send: jest.fn(async () => true) }),
      log
    );

    const result = await processor.processRaw(alert);

    expect(result.suppressed).toBe(1);
    expect(entries).toHaveLength(1);
    expect(entries[0].status).toBe('SUPPRESSED');
  });

  it('records a FAILED delivery with the provider error', async () => {
    const { entries, log } = makeLog();
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [rule]) };
    const processor = new MessageProcessor(
      makeDedup(true),
      ruleSource,
      () => ({
        send: jest.fn(async () => {
          throw new Error('Request failed with status code 500');
        }),
      }),
      log
    );

    const result = await processor.processRaw(alert);

    expect(result.requeue).toBe(true);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      status: 'FAILED',
      error: 'Request failed with status code 500',
    });
  });

  it('still delivers when the delivery log fails', async () => {
    const log: DeliveryLog = {
      record: jest.fn(async () => {
        throw new Error('postgres down');
      }),
    };
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [rule]) };
    const processor = new MessageProcessor(
      makeDedup(true),
      ruleSource,
      () => ({ send: jest.fn(async () => true) }),
      log
    );

    const result = await processor.processRaw(alert);

    expect(result).toMatchObject({ ok: true, requeue: false, delivered: 1 });
  });
});
