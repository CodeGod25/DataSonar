import { Pool } from 'pg';

export type DeliveryStatus = 'SENT' | 'FAILED' | 'SUPPRESSED';

export interface DeliveryRecordInput {
  ruleId: string | null;
  ruleName: string;
  channel: string;
  destination: string;
  alertId: string | null;
  sourceId: string | null;
  pipelineId: string | null;
  severity: string | null;
  anomalyTypes: string[];
  summary: string | null;
  qualityScore: number | null;
  status: DeliveryStatus;
  error?: string | null;
}

export interface DeliveryRecord {
  id: string;
  ruleId: string | null;
  ruleName: string;
  channel: string;
  destination: string;
  alertId: string | null;
  sourceId: string | null;
  pipelineId: string | null;
  severity: string | null;
  anomalyTypes: string[];
  summary: string | null;
  qualityScore: number | null;
  status: DeliveryStatus;
  error: string | null;
  attempts: number;
  createdAt: string;
}

export interface DeliveryLog {
  record(entry: DeliveryRecordInput): Promise<void>;
}

export interface DeliveryListQuery {
  limit: number;
  offset: number;
  status?: DeliveryStatus;
  channel?: string;
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS alert_deliveries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_config_id uuid,
    rule_name varchar(100) NOT NULL,
    channel varchar(20) NOT NULL,
    destination varchar(500) NOT NULL,
    alert_id varchar(200),
    source_id varchar(200),
    pipeline_id varchar(200),
    severity varchar(20),
    anomaly_types text[] NOT NULL DEFAULT '{}',
    summary text,
    quality_score double precision,
    status varchar(20) NOT NULL,
    error text,
    created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS alert_deliveries_created_at_idx
    ON alert_deliveries (created_at DESC);
  CREATE INDEX IF NOT EXISTS alert_deliveries_status_idx
    ON alert_deliveries (status);
`;

export class AlertDeliveryRepository implements DeliveryLog {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async ensureSchema(): Promise<void> {
    await this.pool.query(CREATE_TABLE_SQL);
  }

  async record(entry: DeliveryRecordInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO alert_deliveries (
         alert_config_id, rule_name, channel, destination, alert_id, source_id,
         pipeline_id, severity, anomaly_types, summary, quality_score, status, error
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        entry.ruleId,
        entry.ruleName,
        entry.channel,
        entry.destination,
        entry.alertId,
        entry.sourceId,
        entry.pipelineId,
        entry.severity,
        entry.anomalyTypes,
        entry.summary,
        entry.qualityScore,
        entry.status,
        entry.error ?? null,
      ]
    );
  }

  async list(query: DeliveryListQuery): Promise<{ deliveries: DeliveryRecord[]; total: number }> {
    const filters: string[] = [];
    const values: unknown[] = [];

    if (query.status) {
      values.push(query.status);
      filters.push(`status = $${values.length}`);
    }
    if (query.channel) {
      values.push(query.channel);
      filters.push(`channel = $${values.length}`);
    }

    const whereClause = filters.length > 0 ? `WHERE ${filters.join(' AND ')}` : '';
    const limitPlaceholder = `$${values.length + 1}`;
    const offsetPlaceholder = `$${values.length + 2}`;

    const [result, countResult] = await Promise.all([
      this.pool.query(
        `SELECT d.id, d.alert_config_id, d.rule_name, d.channel, d.destination, d.alert_id,
                d.source_id, d.pipeline_id, d.severity, d.anomaly_types, d.summary,
                d.quality_score, d.status, d.error, d.created_at,
                CASE WHEN d.alert_id IS NULL THEN 1 ELSE (
                  SELECT COUNT(*)::int FROM alert_deliveries d2
                  WHERE d2.alert_id = d.alert_id AND d2.rule_name = d.rule_name
                ) END AS attempts
         FROM alert_deliveries d
         ${whereClause}
         ORDER BY d.created_at DESC
         LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
        [...values, query.limit, query.offset]
      ),
      this.pool.query(
        `SELECT COUNT(*)::int AS total FROM alert_deliveries ${whereClause}`,
        values
      ),
    ]);

    const deliveries = result.rows.map((row) => ({
      id: String(row.id),
      ruleId: row.alert_config_id ? String(row.alert_config_id) : null,
      ruleName: String(row.rule_name),
      channel: String(row.channel),
      destination: String(row.destination),
      alertId: row.alert_id ? String(row.alert_id) : null,
      sourceId: row.source_id ? String(row.source_id) : null,
      pipelineId: row.pipeline_id ? String(row.pipeline_id) : null,
      severity: row.severity ? String(row.severity) : null,
      anomalyTypes: Array.isArray(row.anomaly_types) ? row.anomaly_types.map(String) : [],
      summary: row.summary ? String(row.summary) : null,
      qualityScore: row.quality_score === null ? null : Number(row.quality_score),
      status: String(row.status) as DeliveryStatus,
      error: row.error ? String(row.error) : null,
      attempts: Number(row.attempts ?? 1),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    }));

    return {
      deliveries,
      total: Number(countResult.rows[0]?.total ?? 0),
    };
  }

  async getById(id: string): Promise<DeliveryRecord | null> {
    const result = await this.pool.query(
      `SELECT d.id, d.alert_config_id, d.rule_name, d.channel, d.destination, d.alert_id,
              d.source_id, d.pipeline_id, d.severity, d.anomaly_types, d.summary,
              d.quality_score, d.status, d.error, d.created_at,
              CASE WHEN d.alert_id IS NULL THEN 1 ELSE (
                SELECT COUNT(*)::int FROM alert_deliveries d2
                WHERE d2.alert_id = d.alert_id AND d2.rule_name = d.rule_name
              ) END AS attempts
       FROM alert_deliveries d
       WHERE d.id = $1`,
      [id]
    );
    const row = result.rows[0];
    if (!row) return null;

    return {
      id: String(row.id),
      ruleId: row.alert_config_id ? String(row.alert_config_id) : null,
      ruleName: String(row.rule_name),
      channel: String(row.channel),
      destination: String(row.destination),
      alertId: row.alert_id ? String(row.alert_id) : null,
      sourceId: row.source_id ? String(row.source_id) : null,
      pipelineId: row.pipeline_id ? String(row.pipeline_id) : null,
      severity: row.severity ? String(row.severity) : null,
      anomalyTypes: Array.isArray(row.anomaly_types) ? row.anomaly_types.map(String) : [],
      summary: row.summary ? String(row.summary) : null,
      qualityScore: row.quality_score === null ? null : Number(row.quality_score),
      status: String(row.status) as DeliveryStatus,
      error: row.error ? String(row.error) : null,
      attempts: Number(row.attempts ?? 1),
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
    };
  }

  async deleteOlderThan(days: number): Promise<number> {
    const safeDays = Math.max(1, days);
    const result = await this.pool.query(
      `DELETE FROM alert_deliveries
       WHERE created_at < now() - ($1::int * interval '1 day')`,
      [safeDays]
    );
    return result.rowCount ?? 0;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
