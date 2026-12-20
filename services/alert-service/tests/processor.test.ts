import { AlertRule } from '../src/infra/alertConfig.repository';
import { AlertRuleSource, MessageProcessor } from '../src/processor';
import { NotificationProvider } from '../src/providers/provider.interface';
import { DedupService } from '../src/services/dedup.service';

const alert = {
  event_id: 'evt-1',
  source_id: 'orders-stream',
  pipeline_id: 'orders-stream',
  detected_at: new Date().toISOString(),
  anomaly_types: ['quality_degradation'],
  severity: 'high',
  summary: 'Quality drop',
  quality_score: 0.42,
  record_count: 120,
};

function makeRule(overrides: Partial<AlertRule> = {}): AlertRule {
  return {
    id: 'rule-1',
    name: 'On-call',
    channel: 'EMAIL',
    destination: 'oncall@example.com',
    severityFilter: ['HIGH', 'CRITICAL'],
    sourceFilter: [],
    cooldownMinutes: 15,
    ...overrides,
  };
}

function makeDedup() {
  const sent = new Set<string>();
  return {
    sent,
    dedup: {
      check: jest.fn(async (_a: unknown, ruleId: string) => {
        const signature = 'sig';
        return { allow: !sent.has(`${ruleId}:${signature}`), signature };
      }),
      markSent: jest.fn(async (ruleId: string, signature: string) => {
        sent.add(`${ruleId}:${signature}`);
      }),
    } as unknown as DedupService,
  };
}

describe('MessageProcessor with alert rules', () => {
  it('rejects invalid payloads without reading rules', async () => {
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => []) };
    const provider: NotificationProvider = { send: jest.fn() };
    const processor = new MessageProcessor(makeDedup().dedup, ruleSource, () => provider);

    const result = await processor.processRaw({ ...alert, severity: 'urgent' });

    expect(result).toEqual({ ok: false, requeue: false, reason: 'invalid_schema' });
    expect(ruleSource.listActiveRules).not.toHaveBeenCalled();
  });

  it('acks an alert when no rule matches', async () => {
    const ruleSource: AlertRuleSource = {
      listActiveRules: jest.fn(async () => [makeRule({ severityFilter: ['LOW'] })]),
    };
    const send = jest.fn();
    const processor = new MessageProcessor(makeDedup().dedup, ruleSource, () => ({ send }));

    const result = await processor.processRaw(alert);

    expect(result.ok).toBe(true);
    expect(result.requeue).toBe(false);
    expect(result.reason).toBe('no_matching_rules');
    expect(send).not.toHaveBeenCalled();
  });

  it('sends to each matching rule destination and marks its cooldown', async () => {
    const { dedup } = makeDedup();
    const ruleSource: AlertRuleSource = {
      listActiveRules: jest.fn(async () => [
        makeRule({ id: 'rule-email', channel: 'EMAIL', destination: 'oncall@example.com' }),
        makeRule({
          id: 'rule-slack',
          channel: 'SLACK',
          destination: 'https://hooks.slack.test/1',
          cooldownMinutes: 5,
        }),
        makeRule({ id: 'rule-skipped', severityFilter: ['LOW'] }),
      ]),
    };
    const emailSend = jest.fn(async () => true);
    const slackSend = jest.fn(async () => true);
    const processor = new MessageProcessor(dedup, ruleSource, (channel) =>
      channel === 'EMAIL' ? { send: emailSend } : { send: slackSend },
    );

    const result = await processor.processRaw(alert);

    expect(result).toMatchObject({ ok: true, requeue: false, delivered: 2, suppressed: 0, failed: 0 });
    expect(emailSend).toHaveBeenCalledWith(alert, 'oncall@example.com');
    expect(slackSend).toHaveBeenCalledWith(alert, 'https://hooks.slack.test/1');
    expect(dedup.markSent).toHaveBeenCalledWith('rule-email', 'sig', 900);
    expect(dedup.markSent).toHaveBeenCalledWith('rule-slack', 'sig', 300);
  });

  it('suppresses rules inside their cooldown', async () => {
    const { dedup, sent } = makeDedup();
    sent.add('rule-1:sig');
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [makeRule()]) };
    const send = jest.fn(async () => true);
    const processor = new MessageProcessor(dedup, ruleSource, () => ({ send }));

    const result = await processor.processRaw(alert);

    expect(result).toMatchObject({ ok: true, requeue: false, delivered: 0, suppressed: 1 });
    expect(send).not.toHaveBeenCalled();
  });

  it('requeues when a provider fails and does not start the cooldown', async () => {
    const { dedup } = makeDedup();
    const ruleSource: AlertRuleSource = { listActiveRules: jest.fn(async () => [makeRule()]) };
    const send = jest.fn(async () => {
      throw new Error('SMTP down');
    });
    const processor = new MessageProcessor(dedup, ruleSource, () => ({ send }));

    const result = await processor.processRaw(alert);

    expect(result).toMatchObject({ ok: false, requeue: true, reason: 'delivery_failed', failed: 1 });
    expect(dedup.markSent).not.toHaveBeenCalled();
  });

  it('requeues when the rule store is not reachable', async () => {
    const ruleSource: AlertRuleSource = {
      listActiveRules: jest.fn(async () => {
        throw new Error('connection refused');
      }),
    };
    const processor = new MessageProcessor(makeDedup().dedup, ruleSource, () => ({ send: jest.fn() }));

    const result = await processor.processRaw(alert);

    expect(result).toEqual({ ok: false, requeue: true, reason: 'rule_source_error' });
  });
});
