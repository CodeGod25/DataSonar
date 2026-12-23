'use client';

import { useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { Check, CheckCircle2, Download } from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { useAlerts, useResolveAlert } from '@/hooks/useDashboardData';
import { downloadCsv } from '@/lib/csv';
import { cn, formatDateTime } from '@/lib/utils';

const severityOptions = ['all', 'high', 'medium', 'low'];
const statusOptions = [
  { key: 'active', label: 'Active' },
  { key: 'resolved', label: 'Resolved' },
];

function severityMeta(severity: string) {
  const value = severity.toLowerCase();
  if (value === 'critical') return { label: 'Critical', dot: 'bg-crit' };
  if (value === 'high') return { label: 'High', dot: 'bg-crit' };
  if (value === 'medium') return { label: 'Medium', dot: 'bg-warn' };
  return { label: 'Low', dot: 'bg-ok' };
}

const segmentButton =
  'h-9 rounded-full px-4 text-sm font-medium transition-colors';

const segmentActive = 'bg-surface text-ink shadow-sm';
const segmentIdle = 'text-ink-secondary hover:text-ink';

export default function AnomaliesPage() {
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [filterStatus, setFilterStatus] = useState('active');

  const { data, isLoading, error } = useAlerts({
    severity: filterSeverity !== 'all' ? filterSeverity : undefined,
    status: filterStatus,
  });

  const resolveMutation = useResolveAlert();

  if (isLoading) {
    return <PageLoading label="Loading anomalies" />;
  }

  if (error) {
    return <PageError message="Could not load anomalies. Check that the API is running" />;
  }

  const alerts = data?.alerts || [];

  const handleExport = () => {
    downloadCsv(
      'datasonar-anomalies.csv',
      ['Pipeline', 'Severity', 'Status', 'Anomaly type', 'Message', 'Detected at'],
      alerts.map((alert) => [
        alert.pipelineId,
        alert.severity,
        alert.status,
        alert.anomalyType || 'Anomaly',
        alert.message,
        alert.timestamp,
      ])
    );
  };

  return (
    <PageContainer>
      <PageHeader
        title="Anomalies"
        description="Review and resolve detected data anomalies"
      >
        <button
          type="button"
          onClick={handleExport}
          disabled={alerts.length === 0}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </button>
      </PageHeader>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-full bg-raised p-1">
          {statusOptions.map((option) => (
            <button
              key={option.key}
              type="button"
              onClick={() => setFilterStatus(option.key)}
              aria-pressed={filterStatus === option.key}
              className={cn(
                segmentButton,
                filterStatus === option.key ? segmentActive : segmentIdle
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-full bg-raised p-1">
          {severityOptions.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setFilterSeverity(level)}
              aria-pressed={filterSeverity === level}
              className={cn(
                segmentButton,
                filterSeverity === level ? segmentActive : segmentIdle
              )}
            >
              {level === 'all' ? 'All' : level.charAt(0).toUpperCase() + level.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-4xl space-y-3">
        {alerts.map((alert, index) => {
          const meta = severityMeta(alert.severity);
          return (
            <article
              key={alert.id}
              className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm"
              style={{ '--ds-delay': `${Math.min(index, 6) * 50}ms` } as CSSProperties}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-2 font-medium text-ink">
                      <span className={cn('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden="true" />
                      {meta.label}
                    </span>
                    <Link
                      href={`/pipelines/${alert.pipelineId}`}
                      className="font-mono text-accent underline-offset-2 transition-colors hover:underline"
                    >
                      {alert.pipelineId}
                    </Link>
                    <span className="text-ink-secondary">{alert.anomalyType || 'Anomaly'}</span>
                  </div>
                  <h2 className="text-sm font-medium leading-snug text-ink">{alert.message}</h2>
                  <p className="font-mono text-xs text-ink-muted tabular-nums">
                    {formatDateTime(alert.timestamp)}
                  </p>
                </div>

                {alert.status !== 'resolved' ? (
                  <button
                    type="button"
                    onClick={() => resolveMutation.mutate(alert.id)}
                    disabled={resolveMutation.isPending}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-panel px-4 text-sm font-medium text-panel-ink transition-colors hover:bg-accent hover:text-white active:scale-[0.98] disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5 text-panel-ink/80" aria-hidden="true" />
                    Resolve
                  </button>
                ) : (
                  <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-ok">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Resolved
                  </span>
                )}
              </div>
            </article>
          );
        })}

        {alerts.length === 0 && (
          <div className="rounded-3xl border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
            <CheckCircle2 className="mx-auto h-6 w-6 text-ink-muted" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium text-ink">
              No {filterStatus} anomalies
            </p>
            <p className="mt-1 text-sm text-ink-muted">Nothing matches the current filters</p>
          </div>
        )}
      </div>
    </PageContainer>
  );
}
