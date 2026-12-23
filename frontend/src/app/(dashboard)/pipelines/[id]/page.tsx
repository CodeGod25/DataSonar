'use client';

import { useState, type CSSProperties } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronRight,
  Database,
  Download,
  FileCode2,
  Minus,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { PageContainer, PageError, PageLoading } from '@/components/layout/Page';
import { usePipelineDetail } from '@/hooks/useDashboardData';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import {
  deletePipeline,
  getApiErrorMessage,
  getConnectorStatus,
  runConnector,
} from '@/lib/gateway';
import { downloadCsv } from '@/lib/csv';
import {
  cn,
  formatDate,
  formatDateTime,
  formatScore,
  formatStatusLabel,
  statusDotClass,
} from '@/lib/utils';

const delay = (ms: number) => ({ '--ds-delay': `${ms}ms` }) as CSSProperties;

function dimensionBarClass(value: number) {
  if (value >= 90) return 'bg-ok';
  if (value >= 75) return 'bg-warn';
  return 'bg-crit';
}

function humanizeChangeType(changeType: string) {
  const text = changeType.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function changeKind(changeType: string) {
  const value = changeType.toUpperCase();
  if (value.includes('ADD')) return 'added';
  if (value.includes('REMOV')) return 'removed';
  if (value.includes('TYPE')) return 'type';
  return 'other';
}

function ConnectorPanel({ pipelineId, canRun }: { pipelineId: string; canRun: boolean }) {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['connector-status', pipelineId],
    queryFn: () => getConnectorStatus(pipelineId),
    retry: false,
    refetchInterval: 15000,
  });

  const handleRun = async () => {
    setRunning(true);
    setMessage(null);
    try {
      const result = await runConnector(pipelineId);
      setMessage({
        tone: 'ok',
        text: `Run finished: ${result.rows} rows read (${result.sampleRows} kept in the sample).`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['connector-status', pipelineId] }),
        queryClient.invalidateQueries({ queryKey: ['pipelines', pipelineId] }),
        queryClient.invalidateQueries({ queryKey: ['pipelines'] }),
      ]);
    } catch (err) {
      setMessage({
        tone: 'error',
        text: getApiErrorMessage(err, 'Connector run failed.'),
      });
    } finally {
      setRunning(false);
    }
  };

  const state = data?.state ?? null;
  const schedule = data?.schedule;
  const scheduleText = !schedule
    ? 'Unknown'
    : schedule.pipelineStatus === 'PAUSED'
    ? 'Paused (pipeline is paused)'
    : schedule.intervalSeconds > 0
    ? `Every ${Math.round(schedule.intervalSeconds / 60) || 1} min`
    : 'Manual only (use Run now)';

  return (
    <section
      className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7"
      style={delay(40)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Database connector</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Reads rows from your database with the SELECT query in the pipeline settings.
          </p>
        </div>
        {canRun && (
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            {running ? 'Running...' : 'Run now'}
          </button>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-ink-muted">Loading connector status...</p>
      ) : error ? (
        <p role="alert" className="rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {getApiErrorMessage(error, 'Could not load connector status.')}
        </p>
      ) : !state ? (
        <p className="rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-6 text-center text-sm text-ink-muted">
          No connector runs yet. Set host, user and a SELECT query in the pipeline settings, then click Run now.
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-ink-muted">Last result</dt>
            <dd className={cn('font-medium', state.lastStatus === 'SUCCESS' ? 'text-ok' : 'text-crit')}>
              {state.lastStatus === 'SUCCESS' ? 'Success' : 'Failed'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Last run</dt>
            <dd className="font-mono text-xs text-ink">
              {state.lastRunAt ? formatDateTime(state.lastRunAt) : 'Never'}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Rows read</dt>
            <dd className="font-mono text-xs text-ink tabular-nums">{state.lastRows ?? 0}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Runs</dt>
            <dd className="font-mono text-xs text-ink tabular-nums">{state.totalRuns}</dd>
          </div>
        </dl>
      )}

      {data?.schedule && (
        <p className="mt-3 text-xs text-ink-secondary">
          Schedule: <span className="font-medium text-ink">{scheduleText}</span>
        </p>
      )}

      {state?.lastStatus === 'FAILED' && state.lastError && (
        <p role="alert" className="mt-4 break-words rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 font-mono text-xs text-crit">
          {state.lastError}
        </p>
      )}

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={
            message.tone === 'error'
              ? 'mt-4 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
              : 'mt-4 rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
          }
        >
          {message.text}
        </p>
      )}
    </section>
  );
}

export default function PipelineDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { data: pipeline, isLoading, error } = usePipelineDetail(id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (isLoading) {
    return <PageLoading label="Loading pipeline" />;
  }

  if (error || !pipeline) {
    return <PageError message="Could not load pipeline details. Check that the API is running" />;
  }

  const editable = canEditPipelines(user?.role) && Boolean(pipeline.registryId);
  const canDelete = user?.role === 'ADMIN' && Boolean(pipeline.registryId);

  const dims = pipeline.qualityDimensions || {
    accuracy: 0,
    completeness: 0,
    consistency: 0,
    timeliness: 0,
    validity: 0,
    uniqueness: 0,
  };

  const handleDelete = async () => {
    if (!pipeline.registryId) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deletePipeline(pipeline.registryId);
      await queryClient.invalidateQueries({ queryKey: ['pipelines'] });
      router.push('/pipelines');
    } catch (err) {
      setDeleteError(getApiErrorMessage(err, 'Could not delete pipeline.'));
      setDeleting(false);
    }
  };

  return (
    <PageContainer>
      <nav
        className="motion-fade mb-6 flex items-center text-sm text-ink-secondary"
        aria-label="Breadcrumb"
      >
        <Link href="/pipelines" className="transition-colors hover:text-ink">
          Pipelines
        </Link>
        <ChevronRight className="mx-1 h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
        <span className="truncate font-medium text-ink">{pipeline.name}</span>
      </nav>

      <header className="motion-rise mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[34px]">
              {pipeline.name}
            </h1>
            <span className="inline-flex items-center gap-2 text-sm text-ink-secondary">
              <span className={cn('h-1.5 w-1.5 rounded-full', statusDotClass(pipeline.status))} aria-hidden="true" />
              {formatStatusLabel(pipeline.status)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
              <Database className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {pipeline.sourceType}
            </span>
            <span className="font-mono tabular-nums">
              {pipeline.lastEventAt
                ? `Last event ${formatDateTime(pipeline.lastEventAt)}`
                : 'No events yet'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `datasonar-quality-${pipeline.id}.csv`,
                ['Pipeline', 'Overall score', 'Accuracy', 'Completeness', 'Consistency', 'Timeliness', 'Validity', 'Uniqueness', 'Last event'],
                [[
                  pipeline.name,
                  pipeline.overallScore ?? '',
                  dims.accuracy,
                  dims.completeness,
                  dims.consistency,
                  dims.timeliness,
                  dims.validity,
                  dims.uniqueness,
                  pipeline.lastEventAt ?? '',
                ]]
              )
            }
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export report
          </button>
          {editable && pipeline.registryId && (
              <Link
                href={`/pipelines/${pipeline.registryId}/edit`}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Link>
            )}
            {canDelete && pipeline.registryId && (
              confirmDelete ? (
                <>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="inline-flex h-10 items-center rounded-full bg-crit px-4 text-sm font-medium text-white transition-colors hover:bg-crit/90 active:scale-[0.98] disabled:opacity-60"
                  >
                    {deleting ? 'Deleting...' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-crit/30 bg-surface px-4 text-sm font-medium text-crit transition-colors hover:bg-crit-soft active:scale-[0.98]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete
                </button>
              )
            )}
        </div>
      </header>

      {deleteError && (
        <p role="alert" className="mb-4 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {deleteError}
        </p>
      )}

      <div className="space-y-4">
        {pipeline.sourceType === 'database' && pipeline.registryId && (
          <ConnectorPanel pipelineId={pipeline.registryId} canRun={editable} />
        )}

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7" style={delay(60)}>
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Quality dimensions</h2>
              <p className="mt-0.5 text-xs text-ink-muted">Six-dimension score breakdown</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-ink-muted">Overall</p>
              <p className="text-3xl font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">
                {formatScore(pipeline.overallScore)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
            {Object.entries(dims).map(([key, rawValue], index) => {
              const value = Number(rawValue) || 0;
              return (
                <div key={key}>
                  <div className="mb-2 flex items-baseline justify-between gap-3">
                    <span className="text-sm text-ink-secondary">
                      {key.charAt(0).toUpperCase() + key.slice(1)}
                    </span>
                    <span className="font-mono text-xs text-ink tabular-nums">
                      {formatScore(value)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-overlay">
                    <div
                      className={cn('motion-bar h-full rounded-full', dimensionBarClass(value))}
                      style={{
                        width: `${Math.min(Math.max(value, 0), 100)}%`,
                        ...delay(120 + index * 50),
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7" style={delay(140)}>
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Schema evolution</h2>

          {pipeline.schemaEvents.length > 0 ? (
            <ol className="mt-4 divide-y divide-line">
              {pipeline.schemaEvents.map((event, index) => {
                const kind = changeKind(event.changeType);
                const iconTone =
                  kind === 'added'
                    ? 'bg-ok-soft text-ok'
                    : kind === 'removed'
                    ? 'bg-crit-soft text-crit'
                    : kind === 'type'
                    ? 'bg-accent-soft text-accent'
                    : 'bg-overlay text-ink-secondary';
                return (
                  <li key={`${event.field}-${index}`} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      className={cn(
                        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full',
                        iconTone
                      )}
                    >
                      {kind === 'added' && <Plus className="h-3 w-3" aria-hidden="true" />}
                      {kind === 'removed' && <Minus className="h-3 w-3" aria-hidden="true" />}
                      {kind === 'type' && (
                        <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                      )}
                      {kind === 'other' && <FileCode2 className="h-3 w-3" aria-hidden="true" />}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <p className="text-sm text-ink">
                          <span className="font-mono text-[13px]">{event.field}</span>{' '}
                          <span className="text-ink-secondary">
                            {humanizeChangeType(event.changeType)}
                          </span>
                        </p>
                        <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
                          {formatDate(event.detectedAt)}
                        </span>
                      </div>
                      {kind === 'type' && (
                        <div className="mt-1.5 flex items-center gap-2 font-mono text-xs">
                          <span className="text-ink-muted line-through">{event.oldType}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                          <span className="text-ink">{event.newType}</span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
              No recent schema events
            </p>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
