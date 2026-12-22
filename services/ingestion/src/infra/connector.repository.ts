import { Pool } from 'pg';

export interface ConnectorPipeline {
  id: string;
  name: string;
  sourceType: string;
  sourceConfig: Record<string, unknown>;
  status: string;
}

export interface ConnectorState {
  pipelineId: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  lastRows: number | null;
  lastDurationMs: number | null;
  lastEventId: string | null;
  totalRuns: number;
}

const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;

/**
 * Reads pipeline definitions and writes connector run state in the gateway
 * database. The connector_state table is owned by gateway migrations, so
 * every state read/write tolerates the table not existing yet.
 */
export class ConnectorRepository {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
    this.pool.on('error', () => {
      // Idle client errors must not crash the service.
    });
  }

  private mapPipeline(row: Record<string, unknown>): ConnectorPipeline {
    let sourceConfig: Record<string, unknown> = {};
    const raw = row.sourceConfig ?? row.source_config;
    if (typeof raw === 'string') {
      try {
        sourceConfig = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        sourceConfig = {};
      }
    } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      sourceConfig = raw as Record<string, unknown>;
    }
    return {
      id: String(row.id),
      name: String(row.name),
      sourceType: String(row.sourceType ?? row.source_type),
      sourceConfig,
      status: String(row.status ?? 'UNKNOWN'),
    };
  }

  async listDatabasePipelines(): Promise<ConnectorPipeline[]> {
    try {
      const result = await this.pool.query(
        `SELECT id, name, source_type AS "sourceType", source_config AS "sourceConfig", status
         FROM pipelines
         WHERE source_type = 'database'`
      );
      return result.rows.map((row) => this.mapPipeline(row));
    } catch {
      // Gateway migrations may not have run yet on a fresh database.
      return [];
    }
  }

  async getPipeline(id: string): Promise<ConnectorPipeline | null> {
    if (!UUID_PATTERN.test(id)) {
      return null;
    }
    const result = await this.pool.query(
      `SELECT id, name, source_type AS "sourceType", source_config AS "sourceConfig", status
       FROM pipelines
       WHERE id = $1`,
      [id]
    );
    const row = result.rows[0];
    return row ? this.mapPipeline(row) : null;
  }

  private mapState(row: Record<string, unknown>): ConnectorState {
    const toIso = (value: unknown): string | null => {
      if (!value) return null;
      if (value instanceof Date) return value.toISOString();
      return String(value);
    };
    return {
      pipelineId: String(row.pipeline_id),
      lastRunAt: toIso(row.last_run_at),
      lastStatus: row.last_status ? String(row.last_status) : null,
      lastError: row.last_error ? String(row.last_error) : null,
      lastRows: row.last_rows === null || row.last_rows === undefined ? null : Number(row.last_rows),
      lastDurationMs:
        row.last_duration_ms === null || row.last_duration_ms === undefined
          ? null
          : Number(row.last_duration_ms),
      lastEventId: row.last_event_id ? String(row.last_event_id) : null,
      totalRuns: Number(row.total_runs ?? 0),
    };
  }

  async listStates(): Promise<Map<string, ConnectorState>> {
    const map = new Map<string, ConnectorState>();
    try {
      const result = await this.pool.query(
        `SELECT pipeline_id, last_run_at, last_status, last_error, last_rows,
                last_duration_ms, last_event_id, total_runs
         FROM connector_state`
      );
      for (const row of result.rows) {
        const state = this.mapState(row);
        map.set(state.pipelineId, state);
      }
    } catch {
      // Table does not exist yet or database is down: treat as no runs yet.
    }
    return map;
  }

  async getState(pipelineId: string): Promise<ConnectorState | null> {
    try {
      const result = await this.pool.query(
        `SELECT pipeline_id, last_run_at, last_status, last_error, last_rows,
                last_duration_ms, last_event_id, total_runs
         FROM connector_state
         WHERE pipeline_id = $1`,
        [pipelineId]
      );
      const row = result.rows[0];
      return row ? this.mapState(row) : null;
    } catch {
      return null;
    }
  }

  async saveState(
    pipelineId: string,
    state: {
      lastRunAt: Date;
      lastStatus: 'SUCCESS' | 'FAILED';
      lastError: string | null;
      lastRows: number | null;
      lastDurationMs: number | null;
      lastEventId: string | null;
    }
  ): Promise<void> {
    try {
      await this.pool.query(
        `INSERT INTO connector_state (
           pipeline_id, last_run_at, last_status, last_error, last_rows,
           last_duration_ms, last_event_id, total_runs, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 1, now())
         ON CONFLICT (pipeline_id) DO UPDATE SET
           last_run_at = EXCLUDED.last_run_at,
           last_status = EXCLUDED.last_status,
           last_error = EXCLUDED.last_error,
           last_rows = EXCLUDED.last_rows,
           last_duration_ms = EXCLUDED.last_duration_ms,
           last_event_id = EXCLUDED.last_event_id,
           total_runs = connector_state.total_runs + 1,
           updated_at = now()`,
        [
          pipelineId,
          state.lastRunAt,
          state.lastStatus,
          state.lastError,
          state.lastRows,
          state.lastDurationMs,
          state.lastEventId,
        ]
      );
    } catch {
      // State logging must not fail a connector run.
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
