'use client';

import type { CSSProperties } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  ChevronRight,
  Database,
  FileCode2,
  Minus,
  Plus,
} from 'lucide-react';
import { PageContainer, PageError, PageLoading } from '@/components/layout/Page';
import { usePipelineDetail } from '@/hooks/useDashboardData';
import {
  cn,
  formatCount,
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

export default function PipelineDetailsPage() {
  const params = useParams();
  const id = params.id as string;
  const { data: pipeline, isLoading, error } = usePipelineDetail(id);

  if (isLoading) {
    return <PageLoading label="Loading pipeline" />;
  }

  if (error || !pipeline) {
    return <PageError message="Could not load pipeline details. Check that the API is running" />;
  }

  const dims = pipeline.qualityDimensions || {
    accuracy: 0,
    completeness: 0,
    consistency: 0,
    timeliness: 0,
    validity: 0,
    uniqueness: 0,
  };

  const resourceRows = pipeline.resources
    ? [
        { label: 'CPU', value: `${pipeline.resources.cpu}%` },
        { label: 'RAM', value: pipeline.resources.memory },
        { label: 'Backlog', value: formatCount(pipeline.resources.backlog) },
      ]
    : [];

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

      <header className="motion-rise mb-8">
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
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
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

        <div className="space-y-4">
          <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7" style={delay(100)}>
            <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Resources</h2>
            {pipeline.resources ? (
              <dl className="mt-3 divide-y divide-line">
                {resourceRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
                  >
                    <dt className="text-sm text-ink-secondary">{row.label}</dt>
                    <dd className="font-mono text-sm text-ink tabular-nums">{row.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-ink-muted">
                No live resource telemetry available for this pipeline
              </p>
            )}
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
