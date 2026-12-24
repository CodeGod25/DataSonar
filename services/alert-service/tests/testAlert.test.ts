import { AlertRule } from '../src/infra/alertConfig.repository';
import { MessageProcessor } from '../src/processor';
import { NotificationProvider } from '../src/providers/provider.interface';
import { DedupService } from '../src/services/dedup.service';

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

describe('MessageProcessor.sendTestAlert', () => {
  it('sends a sample alert to the destination and logs it', async () => {
    const send = jest.fn(async () => true);
    const record = jest.fn(async () => undefined);
    const processor = new MessageProcessor(
      {} as DedupService,
      { listActiveRules: jest.fn(async () => []) },
      () => ({ send }),
      { record }
    );

    const result = await processor.sendTestAlert(makeRule());

    expect(result).toEqual({ ok: true, destination: 'oncall@example.com' });
    expect(send).toHaveBeenCalledTimes(1);
    const [alert, destination] = send.mock.calls[0] as unknown as [
      { anomaly_types: string[]; severity: string; source_id: string },
      string,
    ];
    expect(destination).toBe('oncall@example.com');
    expect(alert.anomaly_types).toEqual(['test_alert']);
    expect(alert.severity).toBe('high');
    expect(alert.source_id).toBe('test-pipeline');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ ruleId: 'rule-1', status: 'SENT' })
    );
  });

  it('uses the first source filter and severity of the rule', async () => {
    const send = jest.fn(async () => true);
    const processor = new MessageProcessor(
      {} as DedupService,
      { listActiveRules: jest.fn(async () => []) },
      () => ({ send }),
      { record: jest.fn(async () => undefined) }
    );

    await processor.sendTestAlert(
      makeRule({ severityFilter: ['CRITICAL'], sourceFilter: ['orders-stream'] })
    );

    const [alert] = send.mock.calls[0] as unknown as [{ severity: string; source_id: string }];
    expect(alert.severity).toBe('critical');
    expect(alert.source_id).toBe('orders-stream');
  });

  it('reports provider errors and logs FAILED', async () => {
    const provider: NotificationProvider = {
      send: jest.fn(async () => {
        throw new Error('SMTP connection refused');
      }),
    };
    const record = jest.fn(async () => undefined);
    const processor = new MessageProcessor(
      {} as DedupService,
      { listActiveRules: jest.fn(async () => []) },
      () => provider,
      { record }
    );

    const result = await processor.sendTestAlert(makeRule());

    expect(result).toEqual({ ok: false, error: 'SMTP connection refused' });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'FAILED', error: 'SMTP connection refused' })
    );
  });
});
