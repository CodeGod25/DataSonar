import { randomUUID } from 'crypto';
import { Client as PgClient } from 'pg';
import mysql from 'mysql2/promise';
import { config } from '../config';
import { ConnectorRepository, ConnectorPipeline } from '../infra/connector.repository';
import { KafkaProducerService } from '../producers/kafka.producer';
import { EnrichedEventSchema, PipelineEventSchema } from '../schemas/event.schema';
import { DemoTelemetryService } from './demoTelemetry.service';
import { ConnectorConfig, parseConnectorConfig } from './connectorConfig';
import { logger } from '../utils/logger';

export interface ConnectorRunResult {
  ok: boolean;
  notFound?: boolean;
  invalidConfig?: boolean;
  eventId?: string;
  rows?: number;
  sampleRows?: number;
  durationMs?: number;
  error?: string;
}

export interface ConnectorTestResult {
  ok: boolean;
  error?: string;
  columns?: string[];
  sampleRows?: number;
}

type PlainRow = Record<string, unknown>;

function normaliseValue(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return value.toString('base64');
  if (typeof value === 'bigint') {
    return value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= BigInt(Number.MIN_SAFE_INTEGER)
      ? Number(value)
      : value.toString();
  }
  if (Array.isArray(value)) return value.map(normaliseValue);
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      result[key] = normaliseValue(inner);
    }
    return result;
  }
  return value;
}

function inferSchema(rows: PlainRow[]): Record<string, string> {
  const schema: Record<string, string> = {};
  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      if (schema[key] || value === null || value === undefined) continue;
      if (typeof value === 'number') {
        schema[key] = Number.isInteger(value) ? 'integer' : 'number';
      } else if (typeof value === 'boolean') {
        schema[key] = 'boolean';
      } else if (Array.isArray(value)) {
        schema[key] = 'array';
      } else if (typeof value === 'object') {
        schema[key] = 'object';
      } else {
        schema[key] = 'string';
      }
    }
  }
  return schema;
}

function errorMessage(error: unknown, config?: ConnectorConfig): string {
  let message = error instanceof Error ? error.message : String(error);
  if (config?.password) {
    message = message.split(config.password).join('***');
  }
  return message.slice(0, 500);
}

export class DbConnectorService {
  private readonly repository: ConnectorRepository;
  private readonly kafkaProducer: KafkaProducerService;
  private readonly telemetry: DemoTelemetryService;
  private readonly running = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    repository: ConnectorRepository,
    kafkaProducer: KafkaProducerService,
    telemetry: DemoTelemetryService
  ) {
    this.repository = repository;
    this.kafkaProducer = kafkaProducer;
    this.telemetry = telemetry;
  }

  private async fetchRows(
    connector: ConnectorConfig,
    options: { count: boolean; maxRows: number }
  ): Promise<{ rows: PlainRow[]; total: number }> {
    const limit = Math.max(1, Math.round(options.maxRows));

    if (connector.engine === 'postgres') {
      const client = new PgClient({
        host: connector.host,
        port: connector.port,
        database: connector.database,
        user: connector.user,
        password: connector.password,
        ssl: connector.ssl ? { rejectUnauthorized: false } : false,
        connectionTimeoutMillis: 10000,
        statement_timeout: 30000,
        query_timeout: 35000,
      });
      await client.connect();
      try {
        await client.query('BEGIN READ ONLY');
        let total = 0;
        if (options.count) {
          const countResult = await client.query(
            `SELECT COUNT(*)::bigint AS total FROM (${connector.query}) AS connector_source`
          );
          total = Number(countResult.rows[0]?.total ?? 0);
        }
        const sampleResult = await client.query(
          `SELECT * FROM (${connector.query}) AS connector_source LIMIT ${limit}`
        );
        await client.query('COMMIT');
        const rows = (sampleResult.rows as PlainRow[]).map(
          (row) => normaliseValue(row) as PlainRow
        );
        return { rows, total: options.count ? total : rows.length };
      } finally {
        await client.end().catch(() => undefined);
      }
    }

    const connection = await mysql.createConnection({
      host: connector.host,
      port: connector.port,
      database: connector.database,
      user: connector.user,
      password: connector.password,
      ssl: connector.ssl ? { rejectUnauthorized: false } : undefined,
      connectTimeout: 10000,
      multipleStatements: false,
    });
    try {
      await connection.query('START TRANSACTION READ ONLY');
      let total = 0;
      if (options.count) {
        const [countRows] = await connection.query(
          `SELECT COUNT(*) AS total FROM (${connector.query}) AS connector_source`
        );
        const first = (countRows as Array<Record<string, unknown>>)[0];
        total = Number(first?.total ?? 0);
      }
      const [sampleRows] = await connection.query(
        `SELECT * FROM (${connector.query}) AS connector_source LIMIT ${limit}`
      );
      await connection.commit();
      const rows = (sampleRows as PlainRow[]).map(
        (row) => normaliseValue(row) as PlainRow
      );
      return { rows, total: options.count ? total : rows.length };
    } finally {
      await connection.end().catch(() => undefined);
    }
  }

  async testConnection(rawConfig: unknown): Promise<ConnectorTestResult> {
    const parsed = parseConnectorConfig(rawConfig);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    try {
      const { rows } = await this.fetchRows(parsed.config, { count: false, maxRows: 1 });
      return {
        ok: true,
        columns: rows[0] ? Object.keys(rows[0]) : [],
        sampleRows: rows.length,
      };
    } catch (error) {
      return { ok: false, error: errorMessage(error, parsed.config) };
    }
  }

  private async recordState(
    pipelineId: string,
    startedAt: number,
    result: {
      ok: boolean;
      rows?: number;
      eventId?: string;
      error?: string;
    }
  ): Promise<void> {
    await this.repository.saveState(pipelineId, {
      lastRunAt: new Date(),
      lastStatus: result.ok ? 'SUCCESS' : 'FAILED',
      lastError: result.ok ? null : result.error ?? 'Connector run failed',
      lastRows: result.rows ?? null,
      lastDurationMs: Date.now() - startedAt,
      lastEventId: result.eventId ?? null,
    });
  }

  async runConnector(pipelineId: string): Promise<ConnectorRunResult> {
    let pipeline: ConnectorPipeline | null;
    try {
      pipeline = await this.repository.getPipeline(pipelineId);
    } catch (error) {
      return { ok: false, error: `Could not load pipeline: ${errorMessage(error)}` };
    }
    if (!pipeline || pipeline.sourceType !== 'database') {
      return { ok: false, notFound: true, error: 'Database pipeline not found' };
    }

    const startedAt = Date.now();
    const parsed = parseConnectorConfig(pipeline.sourceConfig);
    if (!parsed.ok) {
      await this.recordState(pipelineId, startedAt, { ok: false, error: parsed.error });
      return { ok: false, invalidConfig: true, error: parsed.error };
    }
    const connector = parsed.config;

    try {
      const { rows, total } = await this.fetchRows(connector, {
        count: true,
        maxRows: connector.maxRows,
      });

      const now = new Date().toISOString();
      const candidate = {
        sourceId: pipeline.name,
        sourceName: pipeline.name,
        sourceType: 'database' as const,
        eventType: connector.eventType,
        timestamp: now,
        data: {
          schema: inferSchema(rows),
          records: rows,
          recordCount: total,
        },
        metadata: {
          pipeline: pipeline.name,
          tags: ['database-connector'],
        },
      };

      const validated = PipelineEventSchema.safeParse(candidate);
      if (!validated.success) {
        const detail = validated.error.issues
          .slice(0, 3)
          .map((issue) => `${issue.path.join('.') || 'event'}: ${issue.message}`)
          .join('; ');
        const message = `Connector event is not valid: ${detail}`;
        await this.recordState(pipelineId, startedAt, { ok: false, error: message });
        return { ok: false, error: message };
      }

      const enriched = EnrichedEventSchema.parse({
        ...validated.data,
        eventId: randomUUID(),
        receivedAt: new Date().toISOString(),
        ingestionService: config.service.name,
        validationStatus: 'valid',
        schemaVersion: '1.0',
      });

      await this.kafkaProducer.sendEvent(enriched);
      await this.telemetry.recordAcceptedEvent(enriched);

      const durationMs = Date.now() - startedAt;
      await this.recordState(pipelineId, startedAt, {
        ok: true,
        rows: total,
        eventId: enriched.eventId,
      });

      logger.info('Database connector run succeeded', {
        pipelineId,
        pipeline: pipeline.name,
        engine: connector.engine,
        totalRows: total,
        sampleRows: rows.length,
        durationMs,
      });

      return {
        ok: true,
        eventId: enriched.eventId,
        rows: total,
        sampleRows: rows.length,
        durationMs,
      };
    } catch (error) {
      const message = errorMessage(error, connector);
      await this.recordState(pipelineId, startedAt, { ok: false, error: message });
      logger.warn('Database connector run failed', { pipelineId, pipeline: pipeline.name, error: message });
      return { ok: false, error: message };
    }
  }

  async getStatus(pipelineId: string): Promise<{ pipeline: ConnectorPipeline | null; state: unknown }> {
    const pipeline = await this.repository.getPipeline(pipelineId);
    const state = await this.repository.getState(pipelineId);
    return { pipeline, state };
  }

  /**
   * Run all ACTIVE connector pipelines that are due. One scheduler tick.
   */
  async runDueConnectors(): Promise<void> {
    const pipelines = await this.repository.listDatabasePipelines();
    if (pipelines.length === 0) return;
    const states = await this.repository.listStates();
    const now = Date.now();

    for (const pipeline of pipelines) {
      if (pipeline.status === 'PAUSED') continue;
      if (this.running.has(pipeline.id)) continue;

      const parsed = parseConnectorConfig(pipeline.sourceConfig);
      if (!parsed.ok) continue;
      if (parsed.config.intervalSeconds <= 0) continue;

      const state = states.get(pipeline.id);
      const lastRunMs = state?.lastRunAt ? Date.parse(state.lastRunAt) : 0;
      if (lastRunMs && now - lastRunMs < parsed.config.intervalSeconds * 1000) continue;

      this.running.add(pipeline.id);
      try {
        await this.runConnector(pipeline.id);
      } catch (error) {
        logger.warn('Connector scheduler tick failed for pipeline', {
          pipelineId: pipeline.id,
          error: errorMessage(error),
        });
      } finally {
        this.running.delete(pipeline.id);
      }
    }
  }

  startScheduler(): void {
    if (!config.connector.enabled || this.timer) return;
    const tick = async () => {
      try {
        await this.runDueConnectors();
      } catch (error) {
        logger.warn('Connector scheduler tick failed', { error: errorMessage(error) });
      }
    };
    this.timer = setInterval(() => {
      void tick();
    }, config.connector.tickMs);
    this.timer.unref?.();
    logger.info('Database connector scheduler started', { tickMs: config.connector.tickMs });
    // First check after startup settles, so gateway migrations can finish.
    setTimeout(() => {
      void tick();
    }, 8000).unref?.();
  }

  stopScheduler(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
