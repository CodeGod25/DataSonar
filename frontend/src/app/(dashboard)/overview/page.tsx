'use client';

import { useState, type CSSProperties } from 'react';
import { RefreshCw, Share2 } from 'lucide-react';
import { VolumeChart } from '@/components/charts/VolumeChart';
import { QualityTrendChart } from '@/components/charts/QualityTrendChart';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { useOverview } from '@/hooks/useDashboardData';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import { createDashboardShareLink, getApiErrorMessage } from '@/lib/gateway';
import { cn, formatCompact, formatScore } from '@/lib/utils';

const delay = (ms: number) => ({ '--ds-delay': `${ms}ms` }) as CSSProperties;

export default function OverviewPage() {
  const { data: metrics, isLoading, error, isFetching, refetch } = useOverview();
  const { user } = useAuth();
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    setShareBusy(true);
    setShareError(null);
    setCopied(false);
    try {
      const result = await createDashboardShareLink();
      setShareUrl(`${window.location.origin}/share?token=${encodeURIComponent(result.token)}`);
    } catch (err) {
      setShareError(getApiErrorMessage(err, 'Could not create share link.'));
    } finally {
      setShareBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  if (isLoading) {
    return <PageLoading label="Loading overview" />;
  }

  if (error || !metrics) {
    return (
      <PageError message="Could not load dashboard metrics. Check that the API is running" />
    );
  }

  const stats = [
    {
      label: 'Total events',
      value: metrics.totalEvents,
      format: formatCompact,
    },
    {
      label: 'Avg quality score',
      value: metrics.avgQualityScore,
      format: formatScore,
    },
    {
      label: 'Active alerts',
      value: metrics.activeAlerts,
      format: formatCompact,
    },
    {
      label: 'Anomalies detected',
      value: metrics.anomaliesDetected,
      format: formatCompact,
    },
  ];

  const maxSourceVolume = Math.max(...metrics.topSources.map((source) => source.volume), 1);

  return (
    <PageContainer>
      <PageHeader
        title="Overview"
        description="Pipeline health and data quality across your clusters over the last 24 hours"
      >
        <span className="text-xs text-ink-muted">Last 24 hours</span>
        {canEditPipelines(user?.role) && (
          <button
            type="button"
            onClick={handleShare}
            disabled={shareBusy}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            {shareBusy ? 'Creating...' : 'Share view'}
          </button>
        )}
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw
            className={cn('h-4 w-4 text-white/85', isFetching && 'animate-spin')}
            aria-hidden="true"
          />
          Refresh
        </button>
      </PageHeader>

      {shareError && (
        <p role="alert" className="mb-4 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
          {shareError}
        </p>
      )}

      {shareUrl && (
        <div className="mb-4 rounded-2xl border border-accent/30 bg-accent-soft p-4">
          <p className="text-sm font-medium text-ink">Read-only dashboard link (valid for 7 days)</p>
          <p className="mt-1 text-xs text-ink-secondary">
            Anyone with this link can see the overview numbers and pipeline list without a login.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              readOnly
              value={shareUrl}
              aria-label="Read-only dashboard link"
              onFocus={(event) => event.currentTarget.select()}
              className="h-10 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 font-mono text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-medium text-white hover:bg-accent-strong"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={() => setShareUrl(null)}
              className="inline-flex h-10 items-center rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink hover:border-ink/30"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        <section
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Key metrics"
        >
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm"
              style={delay(index * 60)}
            >
              <p className="text-xs font-medium text-ink-secondary">{stat.label}</p>
              <p className="mt-4 text-4xl font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">
                <AnimatedNumber value={stat.value} format={stat.format} />
              </p>
            </div>
          ))}
        </section>

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7" style={delay(240)}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-medium text-ink">System volume</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Events per interval over the last 24 hours
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-2">
                <span className="h-0.5 w-4 rounded-full bg-accent" aria-hidden="true" />
                Volume
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-crit" aria-hidden="true" />
                Anomaly
              </span>
            </div>
          </div>
          <div className="mt-5 h-72 w-full">
            <VolumeChart data={metrics.eventsOverTime} />
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
          <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-2" style={delay(300)}>
            <h2 className="text-base font-medium text-ink">Events by source</h2>
            <p className="mt-0.5 text-xs text-ink-muted">Top sources by volume</p>

            <div className="mt-5 space-y-4">
              {metrics.topSources.length === 0 && (
                <p className="text-sm text-ink-muted">No source volume recorded</p>
              )}
              {metrics.topSources.map((source, index) => {
                const width = Math.max((source.volume / maxSourceVolume) * 100, 2);
                return (
                  <div
                    key={`${source.sourceId}-${index}`}
                    className="grid grid-cols-[16px_minmax(0,1fr)_64px] items-center gap-3"
                  >
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="mb-1.5 truncate text-sm text-ink">{source.sourceId}</p>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-overlay">
                        <div
                          className="motion-bar h-full rounded-full bg-accent"
                          style={{ width: `${width}%`, ...delay(320 + index * 60) }}
                        />
                      </div>
                    </div>
                    <span className="text-right font-mono text-xs text-ink-secondary tabular-nums">
                      {formatCompact(source.volume)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-3" style={delay(360)}>
            <h2 className="text-base font-medium text-ink">Quality trend</h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Composite quality score over the last 24 hours
            </p>
            <div className="mt-5 h-44 w-full">
              <QualityTrendChart data={metrics.qualityTrend} />
            </div>
          </section>
        </div>
      </div>
    </PageContainer>
  );
}
