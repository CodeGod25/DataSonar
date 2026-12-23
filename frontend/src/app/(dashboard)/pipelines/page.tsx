'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Database,
  Download,
  Plus,
  Radio,
  RefreshCw,
  Search,
} from 'lucide-react';
import { PageContainer, PageError, PageHeader, PageLoading } from '@/components/layout/Page';
import { usePipelines } from '@/hooks/useDashboardData';
import { downloadCsv } from '@/lib/csv';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import {
  cn,
  formatCount,
  formatDateTime,
  formatScore,
  formatStatusLabel,
  statusDotClass,
} from '@/lib/utils';

function SourceIcon({ sourceType }: { sourceType: string }) {
  const value = sourceType.toLowerCase();
  if (value.includes('postgres')) return <Database className="h-4 w-4" aria-hidden="true" />;
  if (value.includes('kafka') || value.includes('stream')) {
    return <Radio className="h-4 w-4" aria-hidden="true" />;
  }
  return <Cloud className="h-4 w-4" aria-hidden="true" />;
}

function qualityBarClass(score: number) {
  if (score >= 90) return 'bg-ok';
  if (score >= 75) return 'bg-warn';
  return 'bg-crit';
}

export default function PipelinesPage() {
  const { data: pipelines, isLoading, error, isFetching, refetch } = usePipelines();
  const { user } = useAuth();
  const [filterSource, setFilterSource] = useState('All');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const sourceTypeOptions = useMemo(() => {
    const values = new Set((pipelines || []).map((pipeline) => pipeline.sourceType).filter(Boolean));
    return ['All', ...Array.from(values).sort((a, b) => a.localeCompare(b))];
  }, [pipelines]);

  const activeSource = sourceTypeOptions.includes(filterSource) ? filterSource : 'All';

  const filteredPipelines = useMemo(() => {
    const search = query.trim().toLowerCase();
    return (pipelines || []).filter((pipeline) => {
      const matchesSource =
        activeSource === 'All' ||
        pipeline.sourceType.toLowerCase() === activeSource.toLowerCase();
      const matchesQuery =
        !search ||
        pipeline.name.toLowerCase().includes(search) ||
        pipeline.id.toLowerCase().includes(search) ||
        pipeline.sourceType.toLowerCase().includes(search);
      return matchesSource && matchesQuery;
    });
  }, [pipelines, activeSource, query]);

  const totalPages = Math.max(1, Math.ceil(filteredPipelines.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pagePipelines = filteredPipelines.slice(pageStart, pageStart + pageSize);
  const rangeStart = filteredPipelines.length > 0 ? pageStart + 1 : 0;
  const rangeEnd = Math.min(pageStart + pageSize, filteredPipelines.length);

  if (isLoading) {
    return <PageLoading label="Loading pipelines" />;
  }

  if (error) {
    return <PageError message="Could not load pipelines. Check that the API is running" />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Pipelines"
        description="Manage and monitor all active data sources"
      >
        <div className="relative">
          <label htmlFor="source-filter" className="sr-only">
            Source type
          </label>
          <select
            id="source-filter"
            value={activeSource}
            onChange={(event) => {
              setFilterSource(event.target.value);
              setPage(1);
            }}
            className="h-10 appearance-none rounded-full border border-line bg-surface pl-4 pr-9 text-sm text-ink transition-colors hover:border-ink/25 focus:border-accent/60"
          >
            {sourceTypeOptions.map((sourceType) => (
              <option key={sourceType} value={sourceType}>
                {sourceType === 'All' ? 'All source types' : sourceType}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
        </div>

        {canEditPipelines(user?.role) && (
          <Link
            href="/upload"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
          >
            Upload CSV
          </Link>
        )}

        {canEditPipelines(user?.role) && (
          <Link
            href="/pipelines/new"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New pipeline
          </Link>
        )}

        <button
          type="button"
          onClick={() =>
            downloadCsv(
              'datasonar-quality-report.csv',
              ['Pipeline ID', 'Name', 'Source type', 'Status', 'Events', 'Quality score', 'Last event'],
              filteredPipelines.map((pipeline) => [
                pipeline.id,
                pipeline.name,
                pipeline.sourceType,
                pipeline.status,
                pipeline.eventCount,
                pipeline.latestQualityScore ?? '',
                pipeline.lastEventAt ?? '',
              ])
            )
          }
          disabled={filteredPipelines.length === 0}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </button>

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

      <div className="motion-rise overflow-hidden rounded-3xl border border-line bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-6">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              aria-label="Search pipelines"
              placeholder="Search pipelines"
              className="h-10 w-full rounded-full border border-line bg-canvas pl-10 pr-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60"
            />
          </div>
          <p className="text-xs text-ink-muted">
            {filteredPipelines.length} {filteredPipelines.length === 1 ? 'pipeline' : 'pipelines'}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="px-4 py-3.5 text-xs font-medium text-ink-muted sm:px-6">
                  Pipeline
                </th>
                <th className="px-4 py-3.5 text-xs font-medium text-ink-muted sm:px-6">Source</th>
                <th className="px-4 py-3.5 text-xs font-medium text-ink-muted sm:px-6">Status</th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-ink-muted sm:px-6">
                  Events
                </th>
                <th className="px-4 py-3.5 text-xs font-medium text-ink-muted sm:px-6">Quality</th>
              </tr>
            </thead>
            <tbody>
              {pagePipelines.map((pipeline) => {
                const score = pipeline.latestQualityScore;
                return (
                  <tr
                    key={pipeline.id}
                    className="border-b border-line transition-colors last:border-0 hover:bg-canvas"
                  >
                    <td className="px-4 py-3.5 sm:px-6">
                      <Link
                        href={`/pipelines/${pipeline.id}`}
                        className="text-sm font-medium text-ink transition-colors hover:text-accent"
                      >
                        {pipeline.name}
                      </Link>
                      <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
                        {pipeline.lastEventAt
                          ? formatDateTime(pipeline.lastEventAt)
                          : 'No events yet'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 sm:px-6">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-raised text-ink-secondary">
                          <SourceIcon sourceType={pipeline.sourceType} />
                        </span>
                        <span className="text-sm text-ink-secondary">{pipeline.sourceType}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 sm:px-6">
                      <span className="inline-flex items-center gap-2 text-sm text-ink">
                        <span
                          className={cn('h-1.5 w-1.5 rounded-full', statusDotClass(pipeline.status))}
                          aria-hidden="true"
                        />
                        {formatStatusLabel(pipeline.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-sm text-ink tabular-nums sm:px-6">
                      {formatCount(Number(pipeline.eventCount) || 0)}
                    </td>
                    <td className="px-4 py-3.5 sm:px-6">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-overlay">
                          <div
                            className={cn('motion-bar h-full rounded-full', qualityBarClass(score ?? 0))}
                            style={{
                              width: `${Math.min(Math.max(score ?? 0, 0), 100)}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono text-xs text-ink-secondary tabular-nums">
                          {formatScore(score)}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {pagePipelines.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-14 text-center">
                    <Search className="mx-auto mb-2 h-5 w-5 text-ink-muted" aria-hidden="true" />
                    <p className="text-sm text-ink-secondary">No pipelines match these filters</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-4 py-4 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="tabular-nums">
            Showing <span className="font-mono text-ink">{rangeStart}</span> to{' '}
            <span className="font-mono text-ink">{rangeEnd}</span> of{' '}
            <span className="font-mono text-ink">{filteredPipelines.length}</span> pipelines
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(current - 1, 1))}
              disabled={safePage <= 1}
              aria-label="Previous page"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors hover:border-ink/25 hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1 font-mono text-xs text-ink-secondary tabular-nums">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(current + 1, totalPages))}
              disabled={safePage >= totalPages}
              aria-label="Next page"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface text-ink-secondary transition-colors hover:border-ink/25 hover:text-ink disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
