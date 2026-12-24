import { Pool } from 'pg';

export type MetricRuleMetric = 'quality_score' | 'record_count' | 'anomaly_count' | 'no_events';
export type MetricRuleComparator = 'lt' | 'gt';
export type MetricRuleSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface MetricAlertRule {
  id: string;
  name: string;
  pipeline: string;
  metric: MetricRuleMetric;
  comparator: MetricRuleComparator;
  threshold: number;
  windowMinutes: number;
  severity: MetricRuleSeverity;
  channel: 'EMAIL' | 'SLACK' | 'WEBHOOK';
  destination: string;
  cooldownMinutes: number;
  userId?: string;
}

const COLUMNS = `id, name, pipeline, metric, comparator, threshold,
  window_minutes, severity, channel, destination, cooldown_minutes, user_id`;

const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;

/**
 * Metric alert rules live in the gateway database (metric_alert_rules table).
 * The table is created by gateway migrations, so reads tolerate it missing.
 */
export class MetricRuleRepository {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
    this.pool.on('error', () => {
      // Idle client errors must not crash the service.
    });
  }

  private mapRow(row: Record<string, unknown>): MetricAlertRule {
    return {
      id: String(row.id),
      name: String(row.name),
      pipeline: row.pipeline ? String(row.pipeline) : '',
      metric: String(row.metric) as MetricRuleMetric,
      comparator: String(row.comparator) === 'gt' ? 'gt' : 'lt',
      threshold: Number(row.threshold) || 0,
      windowMinutes: Number(row.window_minutes) || 15,
      severity: String(row.severity).toUpperCase() as MetricRuleSeverity,
      channel: String(row.channel) as MetricAlertRule['channel'],
      destination: String(row.destination),
      cooldownMinutes: Number(row.cooldown_minutes) || 15,
      userId: row.user_id ? String(row.user_id) : undefined,
    };
  }

  async listActiveRules(): Promise<MetricAlertRule[]> {
    try {
      const result = await this.pool.query(
        `SELECT ${COLUMNS} FROM metric_alert_rules WHERE is_active = true`
      );
      return result.rows.map((row) => this.mapRow(row));
    } catch {
      // Table does not exist yet (fresh database before migrations).
      return [];
    }
  }

  async getRuleById(id: string): Promise<MetricAlertRule | null> {
    if (!UUID_PATTERN.test(id)) {
      return null;
    }
    try {
      const result = await this.pool.query(
        `SELECT ${COLUMNS} FROM metric_alert_rules WHERE id = $1`,
        [id]
      );
      const row = result.rows[0];
      return row ? this.mapRow(row) : null;
    } catch {
      return null;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
