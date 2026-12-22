'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import {
  testConnector,
  getApiErrorMessage,
  type ConnectorEngine,
} from '@/lib/gateway';

export type PipelineSourceType = 'database' | 'api' | 'file' | 'stream' | 'webhook';

export interface PipelineFormValues {
  name: string;
  description: string;
  sourceType: PipelineSourceType;
  sourceConfig: Record<string, unknown>;
  status?: 'ACTIVE' | 'PAUSED';
}

interface PipelineFormProps {
  mode: 'create' | 'edit';
  initialName?: string;
  initialDescription?: string;
  initialSourceType?: PipelineSourceType;
  initialSourceConfig?: Record<string, unknown>;
  initialStatus?: 'ACTIVE' | 'PAUSED';
  submitting: boolean;
  error: string | null;
  cancelHref: string;
  onSubmit: (values: PipelineFormValues) => void;
}

const sourceTypes: PipelineSourceType[] = ['database', 'api', 'file', 'stream', 'webhook'];

const inputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

const labelClass = 'mb-1.5 block text-sm font-medium text-ink';

function readString(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}

export function PipelineForm({
  mode,
  initialName = '',
  initialDescription = '',
  initialSourceType = 'stream',
  initialSourceConfig = {},
  initialStatus = 'ACTIVE',
  submitting,
  error,
  cancelHref,
  onSubmit,
}: PipelineFormProps) {
  const initial = initialSourceConfig ?? {};
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [sourceType, setSourceType] = useState<PipelineSourceType>(initialSourceType);
  const [sourceConfigText, setSourceConfigText] = useState(JSON.stringify(initial, null, 2));
  const [status, setStatus] = useState<'ACTIVE' | 'PAUSED'>(initialStatus);
  const [localError, setLocalError] = useState<string | null>(null);

  // Database connector fields (used when sourceType is "database")
  const initialEngine = readString(initial, 'engine') || readString(initial, 'connector');
  const [engine, setEngine] = useState<ConnectorEngine>(
    initialEngine === 'mysql' || initialEngine === 'mariadb' ? 'mysql' : 'postgres'
  );
  const [host, setHost] = useState(readString(initial, 'host'));
  const [port, setPort] = useState(readString(initial, 'port'));
  const [database, setDatabase] = useState(readString(initial, 'database'));
  const [user, setUser] = useState(readString(initial, 'user'));
  const [password, setPassword] = useState(readString(initial, 'password'));
  const [ssl, setSsl] = useState(initial.ssl === true || initial.ssl === 'true');
  const [query, setQuery] = useState(readString(initial, 'query'));
  const [intervalSeconds, setIntervalSeconds] = useState(
    initial.intervalSeconds !== undefined ? readString(initial, 'intervalSeconds') : '300'
  );
  const [maxRows, setMaxRows] = useState(
    initial.maxRows !== undefined ? readString(initial, 'maxRows') : '500'
  );
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const buildConnectorConfig = (): Record<string, unknown> => {
    const portNumber = port.trim() === '' ? (engine === 'mysql' ? 3306 : 5432) : Number(port);
    const intervalNumber = intervalSeconds.trim() === '' ? 300 : Number(intervalSeconds);
    const maxRowsNumber = maxRows.trim() === '' ? 500 : Number(maxRows);
    return {
      engine,
      host: host.trim(),
      port: portNumber,
      database: database.trim(),
      user: user.trim(),
      password,
      ssl,
      query: query.trim(),
      intervalSeconds: intervalNumber,
      maxRows: maxRowsNumber,
    };
  };

  const validateConnector = (): string | null => {
    const config = buildConnectorConfig();
    if (!Number.isInteger(config.port) || (config.port as number) < 1 || (config.port as number) > 65535) {
      return 'Port must be a number from 1 to 65535.';
    }
    if (
      !Number.isFinite(config.intervalSeconds) ||
      (config.intervalSeconds as number) < 0 ||
      (config.intervalSeconds as number) > 604800
    ) {
      return 'Run interval must be 0 (manual only) or a number of seconds up to 604800.';
    }
    if (
      !Number.isFinite(config.maxRows) ||
      (config.maxRows as number) < 1 ||
      (config.maxRows as number) > 5000
    ) {
      return 'Max rows must be a number from 1 to 5000.';
    }
    const trimmedQuery = query.trim().replace(/;+\s*$/, '');
    if (trimmedQuery && !/^(select|with)\b/i.test(trimmedQuery)) {
      return 'Query must start with SELECT or WITH.';
    }
    if (trimmedQuery.includes(';')) {
      return 'Query must be one statement. Remove the ";" in the middle.';
    }
    return null;
  };

  const handleTest = async () => {
    setLocalError(null);
    setTestResult(null);
    const validationError = validateConnector();
    if (validationError) {
      setTestResult({ tone: 'error', text: validationError });
      return;
    }
    if (!host.trim() || !database.trim() || !user.trim() || !query.trim()) {
      setTestResult({
        tone: 'error',
        text: 'Fill in host, database, user and query before testing.',
      });
      return;
    }
    setTesting(true);
    try {
      const result = await testConnector(buildConnectorConfig());
      setTestResult({ tone: 'ok', text: result.message });
    } catch (err) {
      setTestResult({
        tone: 'error',
        text: getApiErrorMessage(err, 'Could not connect. Check the connection details.'),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (mode === 'create' && !/^[a-z0-9-]+$/.test(trimmedName)) {
      setLocalError('Name must use lowercase letters, numbers, and hyphens only.');
      return;
    }

    let parsedConfig: Record<string, unknown>;
    if (sourceType === 'database') {
      const connectorError = validateConnector();
      if (connectorError) {
        setLocalError(connectorError);
        return;
      }
      parsedConfig = buildConnectorConfig();
    } else {
      let parsed: unknown;
      try {
        parsed = JSON.parse(sourceConfigText || '{}');
      } catch {
        setLocalError('Source config must be valid JSON.');
        return;
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        setLocalError('Source config must be a JSON object, for example {"topic": "orders"}.');
        return;
      }
      parsedConfig = parsed as Record<string, unknown>;
    }

    onSubmit({
      name: trimmedName,
      description: description.trim(),
      sourceType,
      sourceConfig: parsedConfig,
      status: mode === 'edit' ? status : undefined,
    });
  };

  const shownError = localError || error;

  return (
    <form
      onSubmit={handleSubmit}
      className="motion-rise max-w-2xl space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8"
      noValidate
    >
      <div>
        <label htmlFor="pipeline-name" className={labelClass}>
          Name
        </label>
        <input
          id="pipeline-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          readOnly={mode === 'edit'}
          placeholder="orders-stream"
          className={cn(inputClass, 'font-mono', mode === 'edit' && 'opacity-70')}
        />
        <p className="mt-1.5 text-xs text-ink-muted">
          {mode === 'edit'
            ? 'The name is the source ID that events use, so it cannot be changed.'
            : 'Lowercase letters, numbers, and hyphens. This is the source ID events will use.'}
        </p>
      </div>

      <div>
        <label htmlFor="pipeline-description" className={labelClass}>
          Description
        </label>
        <input
          id="pipeline-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What this pipeline carries"
          className={inputClass}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pipeline-source-type" className={labelClass}>
            Source type
          </label>
          <select
            id="pipeline-source-type"
            value={sourceType}
            onChange={(event) => setSourceType(event.target.value as PipelineSourceType)}
            disabled={mode === 'edit'}
            className={cn(inputClass, 'appearance-none', mode === 'edit' && 'opacity-70')}
          >
            {sourceTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {mode === 'edit' && (
          <div>
            <label htmlFor="pipeline-status" className={labelClass}>
              Status
            </label>
            <select
              id="pipeline-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as 'ACTIVE' | 'PAUSED')}
              className={cn(inputClass, 'appearance-none')}
            >
              <option value="ACTIVE">Active</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>
        )}
      </div>

      {sourceType === 'database' ? (
        <div className="space-y-4 rounded-2xl border border-line bg-canvas/60 p-4 sm:p-5">
          <div>
            <h3 className="text-sm font-semibold text-ink">Database connector</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              DataSonar reads rows from your database with a read-only SELECT query and sends them to this pipeline on a schedule. Connection details, including the password, are stored in the DataSonar database.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="connector-engine" className={labelClass}>
                Database type
              </label>
              <select
                id="connector-engine"
                value={engine}
                onChange={(event) => {
                  const next = event.target.value as ConnectorEngine;
                  setEngine(next);
                  if (port === '' || port === '5432' || port === '3306') {
                    setPort(next === 'mysql' ? '3306' : '5432');
                  }
                }}
                className={cn(inputClass, 'appearance-none')}
              >
                <option value="postgres">PostgreSQL</option>
                <option value="mysql">MySQL / MariaDB</option>
              </select>
            </div>
            <div>
              <label htmlFor="connector-port" className={labelClass}>
                Port
              </label>
              <input
                id="connector-port"
                value={port}
                onChange={(event) => setPort(event.target.value)}
                placeholder={engine === 'mysql' ? '3306' : '5432'}
                inputMode="numeric"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="connector-host" className={labelClass}>
                Host
              </label>
              <input
                id="connector-host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="db.company.local"
                className={cn(inputClass, 'font-mono')}
              />
            </div>
            <div>
              <label htmlFor="connector-database" className={labelClass}>
                Database name
              </label>
              <input
                id="connector-database"
                value={database}
                onChange={(event) => setDatabase(event.target.value)}
                placeholder="sales"
                className={cn(inputClass, 'font-mono')}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="connector-user" className={labelClass}>
                User
              </label>
              <input
                id="connector-user"
                value={user}
                onChange={(event) => setUser(event.target.value)}
                placeholder="readonly_user"
                className={cn(inputClass, 'font-mono')}
              />
            </div>
            <div>
              <label htmlFor="connector-password" className={labelClass}>
                Password
              </label>
              <input
                id="connector-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete="new-password"
                placeholder="Database password"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label htmlFor="connector-query" className={labelClass}>
              Query (SELECT only)
            </label>
            <textarea
              id="connector-query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              rows={4}
              spellCheck={false}
              placeholder={'SELECT id, customer_id, amount, created_at FROM orders'}
              className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 font-mono text-xs leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              One SELECT statement. DataSonar runs it in a read-only transaction and keeps a sample of rows. Leave this empty to save the pipeline without turning the connector on.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="connector-interval" className={labelClass}>
                Run every (seconds)
              </label>
              <input
                id="connector-interval"
                value={intervalSeconds}
                onChange={(event) => setIntervalSeconds(event.target.value)}
                inputMode="numeric"
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-muted">Use 0 for manual runs only.</p>
            </div>
            <div>
              <label htmlFor="connector-maxrows" className={labelClass}>
                Max rows per run
              </label>
              <input
                id="connector-maxrows"
                value={maxRows}
                onChange={(event) => setMaxRows(event.target.value)}
                inputMode="numeric"
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-muted">Rows kept in the event sample. 1 to 5000.</p>
            </div>
          </div>

          <label htmlFor="connector-ssl" className="inline-flex items-center gap-2 text-sm text-ink-secondary">
            <input
              id="connector-ssl"
              type="checkbox"
              checked={ssl}
              onChange={(event) => setSsl(event.target.checked)}
              className="h-4 w-4 rounded border-line accent-accent"
            />
            Use SSL
          </label>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
            >
              {testing ? 'Testing...' : 'Test connection'}
            </button>
            {testResult && (
              <p
                role={testResult.tone === 'error' ? 'alert' : 'status'}
                className={cn(
                  'text-xs',
                  testResult.tone === 'error' ? 'text-crit' : 'text-ok'
                )}
              >
                {testResult.text}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div>
          <label htmlFor="pipeline-config" className={labelClass}>
            Source config (JSON)
          </label>
          <textarea
            id="pipeline-config"
            value={sourceConfigText}
            onChange={(event) => setSourceConfigText(event.target.value)}
            rows={6}
            spellCheck={false}
            className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 font-mono text-xs leading-relaxed text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
          />
          <p className="mt-1.5 text-xs text-ink-muted">
            Connection details for this source. Stored as a JSON object.
          </p>
        </div>
      )}

      {shownError && (
        <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {shownError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          {submitting ? 'Saving...' : mode === 'create' ? 'Create pipeline' : 'Save changes'}
        </button>
        <Link
          href={cancelHref}
          className="inline-flex h-11 items-center rounded-full border border-ink/15 bg-surface px-5 text-sm font-medium text-ink transition-colors hover:border-ink/30"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
