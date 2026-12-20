import { Pool } from 'pg';

export type AlertChannel = 'EMAIL' | 'SLACK' | 'WEBHOOK';

export interface AlertRule {
  id: string;
  name: string;
  channel: AlertChannel;
  destination: string;
  severityFilter: string[];
  sourceFilter: string[];
  cooldownMinutes: number;
}

export function parsePgTextArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String);
  }
  if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) {
    const inner = value.slice(1, -1).trim();
    if (!inner) {
      return [];
    }
    const tokens = inner.match(/"(?:[^"\\]|\\.)*"|[^,]+/g) ?? [];
    return tokens
      .map((item) => item.trim())
      .map((item) =>
        item.startsWith('"') && item.endsWith('"')
          ? item.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
          : item
      )
      .filter(Boolean);
  }
  return [];
}

export class AlertConfigRepository {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
  }

  async listActiveRules(): Promise<AlertRule[]> {
    const result = await this.pool.query(
      `SELECT id, name, channel, destination, "severityFilter", "sourceFilter", cooldown_minutes
       FROM alert_configs
       WHERE is_active = true`
    );

    return result.rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      channel: String(row.channel) as AlertChannel,
      destination: String(row.destination),
      severityFilter: parsePgTextArray(row.severityFilter),
      sourceFilter: parsePgTextArray(row.sourceFilter),
      cooldownMinutes: Number(row.cooldown_minutes) || 15,
    }));
  }

  async healthcheck(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
