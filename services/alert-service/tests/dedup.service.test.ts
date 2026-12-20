import { DedupService } from '../src/services/dedup.service';

const payload = {
  event_id: 'evt-1',
  source_id: 'source-1',
  pipeline_id: 'pipeline-1',
  detected_at: new Date().toISOString(),
  anomaly_types: ['quality'],
  severity: 'high' as const,
  summary: 'Quality drop',
  quality_score: 0.42,
  record_count: 120,
};

function makeRedis() {
  const state = new Map<string, string>();
  const ttls = new Map<string, number>();
  return {
    state,
    ttls,
    redis: {
      get: jest.fn(async (key: string) => state.get(key) ?? null),
      setex: jest.fn(async (key: string, ttl: number, value: string) => {
        state.set(key, value);
        ttls.set(key, ttl);
      }),
      incr: jest.fn(async (_key: string) => 1),
    },
  };
}

describe('DedupService', () => {
  it('allows an alert until the rule cooldown is marked, then suppresses it', async () => {
    const { redis, ttls } = makeRedis();
    const service = new DedupService(redis as never, 900);

    const first = await service.check(payload, 'rule-1');
    expect(first.allow).toBe(true);

    await service.markSent('rule-1', first.signature, 15 * 60);
    const second = await service.check(payload, 'rule-1');

    expect(second.allow).toBe(false);
    expect(redis.incr).toHaveBeenCalledTimes(1);
    expect(ttls.get(`alert:dedup:rule-1:${first.signature}`)).toBe(900);
  });

  it('tracks cooldowns separately for each rule', async () => {
    const { redis } = makeRedis();
    const service = new DedupService(redis as never);

    const first = await service.check(payload, 'rule-1');
    await service.markSent('rule-1', first.signature, 60);

    const otherRule = await service.check(payload, 'rule-2');
    expect(otherRule.allow).toBe(true);
  });

  it('does not suppress a rule when markSent was not called', async () => {
    const { redis } = makeRedis();
    const service = new DedupService(redis as never);

    await service.check(payload, 'rule-1');
    const retry = await service.check(payload, 'rule-1');

    expect(retry.allow).toBe(true);
  });
});
