import { AlertRule } from '../src/infra/alertConfig.repository';
import { AlertPayload } from '../src/schemas/alert.schema';
import { ruleMatchesAlert } from '../src/services/ruleMatcher.service';

const alert: AlertPayload = {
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

function rule(overrides: Partial<AlertRule> = {}): AlertRule {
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

describe('ruleMatchesAlert', () => {
  it('matches severity without case sensitivity', () => {
    expect(ruleMatchesAlert(rule(), alert)).toBe(true);
    expect(ruleMatchesAlert(rule({ severityFilter: ['high'] }), alert)).toBe(true);
  });

  it('rejects when severity is not in the filter', () => {
    expect(ruleMatchesAlert(rule({ severityFilter: ['LOW', 'MEDIUM'] }), alert)).toBe(false);
  });

  it('matches all sources when sourceFilter is empty', () => {
    expect(ruleMatchesAlert(rule({ sourceFilter: [] }), alert)).toBe(true);
  });

  it('matches source_id or pipeline_id names in sourceFilter', () => {
    expect(ruleMatchesAlert(rule({ sourceFilter: ['orders-stream'] }), alert)).toBe(true);
    expect(
      ruleMatchesAlert(rule({ sourceFilter: ['payments-cdc', 'ORDERS-STREAM'] }), alert)
    ).toBe(true);
    expect(ruleMatchesAlert(rule({ sourceFilter: ['payments-cdc'] }), alert)).toBe(false);
  });
});
