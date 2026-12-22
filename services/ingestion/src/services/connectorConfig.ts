/**
 * Configuration for a database connector pipeline.
 *
 * The connector is stored in pipeline.sourceConfig (JSON). It reads from an
 * external PostgreSQL or MySQL database with a single read-only SELECT query
 * and sends the rows to DataSonar as a snapshot event.
 */

export type ConnectorEngine = 'postgres' | 'mysql';

export interface ConnectorConfig {
  engine: ConnectorEngine;
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: boolean;
  query: string;
  intervalSeconds: number;
  maxRows: number;
  eventType: 'snapshot' | 'incremental';
}

export type ParseConnectorResult =
  | { ok: true; config: ConnectorConfig }
  | { ok: false; error: string };

const DEFAULT_PORTS: Record<ConnectorEngine, number> = {
  postgres: 5432,
  mysql: 3306,
};

// Keywords that must not appear in a connector query. The read-only
// transaction is the main guard; this check stops mistakes earlier.
const FORBIDDEN_KEYWORDS =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|merge|repl|lock|vacuum|analyze|set|begin|commit|rollback)\b/i;

const asString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function parseConnectorConfig(raw: unknown): ParseConnectorResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Connector config is missing.' };
  }
  const data = raw as Record<string, unknown>;

  const rawEngine = asString(data.engine ?? data.connector).toLowerCase();
  const engine: ConnectorEngine | null =
    rawEngine === 'postgres' || rawEngine === 'postgresql'
      ? 'postgres'
      : rawEngine === 'mysql' || rawEngine === 'mariadb'
      ? 'mysql'
      : null;
  if (!engine) {
    return { ok: false, error: 'Connector is not set up yet. Set "engine" to "postgres" or "mysql".' };
  }

  const host = asString(data.host);
  const database = asString(data.database);
  const user = asString(data.user);
  if (!host) return { ok: false, error: 'Connector needs a host.' };
  if (!database) return { ok: false, error: 'Connector needs a database name.' };
  if (!user) return { ok: false, error: 'Connector needs a user name.' };

  const rawPort = data.port === undefined || data.port === '' ? DEFAULT_PORTS[engine] : Number(data.port);
  if (!Number.isInteger(rawPort) || rawPort < 1 || rawPort > 65535) {
    return { ok: false, error: 'Connector port must be a number from 1 to 65535.' };
  }

  const rawQuery = typeof data.query === 'string' ? data.query.trim() : '';
  const query = rawQuery.replace(/;+\s*$/, '').trim();
  if (!query) {
    return { ok: false, error: 'Connector needs a SELECT query.' };
  }
  if (query.includes(';')) {
    return { ok: false, error: 'Connector query must be one statement. Remove the ";" in the middle.' };
  }
  if (!/^(select|with)\b/i.test(query)) {
    return { ok: false, error: 'Connector query must start with SELECT or WITH.' };
  }
  if (FORBIDDEN_KEYWORDS.test(query)) {
    return {
      ok: false,
      error: 'Connector query must be read-only. Remove write keywords such as INSERT, UPDATE or DELETE.',
    };
  }

  const rawInterval = data.intervalSeconds === undefined || data.intervalSeconds === ''
    ? 300
    : Number(data.intervalSeconds);
  if (!Number.isFinite(rawInterval) || rawInterval < 0 || rawInterval > 604800) {
    return { ok: false, error: 'Run interval must be 0 (manual only) or a number of seconds up to 604800.' };
  }

  const rawMaxRows = data.maxRows === undefined || data.maxRows === ''
    ? 500
    : Number(data.maxRows);
  if (!Number.isFinite(rawMaxRows) || rawMaxRows < 1) {
    return { ok: false, error: 'Max rows must be a number from 1 to 5000.' };
  }

  const eventType = data.eventType === 'incremental' ? 'incremental' : 'snapshot';

  return {
    ok: true,
    config: {
      engine,
      host,
      port: rawPort,
      database,
      user,
      password: typeof data.password === 'string' ? data.password : '',
      ssl: data.ssl === true || String(data.ssl).toLowerCase() === 'true',
      query,
      intervalSeconds: Math.round(rawInterval),
      maxRows: Math.min(5000, Math.round(rawMaxRows)),
      eventType,
    },
  };
}
