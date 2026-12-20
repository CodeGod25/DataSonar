import crypto from 'crypto';

import { RedisClient } from '../infra/redis.client';
import { AlertPayload } from '../schemas/alert.schema';

export class DedupService {
  private readonly redis: RedisClient;

  constructor(redis: RedisClient, _defaultTtlSeconds?: number) {
    this.redis = redis;
  }

  generateSignature(alert: AlertPayload): string {
    const anomalyKey = [...alert.anomaly_types].sort().join(',');
    const raw = `${alert.source_id}|${anomalyKey}`;
    return crypto.createHash('sha256').update(raw).digest('hex');
  }

  private dedupKey(ruleId: string, signature: string): string {
    return `alert:dedup:${ruleId}:${signature}`;
  }

  private suppressedKey(ruleId: string, signature: string): string {
    return `alert:suppressed:${ruleId}:${signature}`;
  }

  /**
   * Check if a rule may send this alert. Does not start the cooldown.
   * Call markSent after a successful send.
   */
  async check(
    alert: AlertPayload,
    ruleId: string
  ): Promise<{ allow: boolean; signature: string }> {
    const signature = this.generateSignature(alert);
    const existing = await this.redis.get(this.dedupKey(ruleId, signature));
    if (existing) {
      await this.redis.incr(this.suppressedKey(ruleId, signature));
      return { allow: false, signature };
    }
    return { allow: true, signature };
  }

  /**
   * Start the cooldown for a rule after a successful send.
   */
  async markSent(ruleId: string, signature: string, ttlSeconds: number): Promise<void> {
    const ttl = Math.max(1, Math.round(ttlSeconds));
    await this.redis.setex(this.dedupKey(ruleId, signature), ttl, '1');
    await this.redis.setex(this.suppressedKey(ruleId, signature), ttl, '0');
  }
}
