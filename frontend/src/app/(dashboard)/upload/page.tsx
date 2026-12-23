'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Send, Upload } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layout/Page';
import { canEditPipelines, useAuth } from '@/hooks/useAuth';
import {
  buildPayload,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  parseCsv,
  type ParsedCsv,
} from '@/lib/csv';
import { getApiErrorMessage, ingestEvent, type IngestAcceptedResponse } from '@/lib/gateway';
import { formatDateTime } from '@/lib/utils';

const inputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60 disabled:opacity-70';

interface LoadedFile {
  name: string;
  rows: ParsedCsv['rows'];
  recordCount: number;
  payload: ReturnType<typeof buildPayload>;
}

interface UploadHistoryItem {
  id: string;
  fileName: string;
  pipelineId: string;
  pipelineName: string;
  rows: number;
  eventId: string;
  at: string;
}

const HISTORY_KEY = 'datasonar.uploadHistory';
const HISTORY_LIMIT = 10;

function readHistory(): UploadHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as UploadHistoryItem[];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export default function UploadCsvPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sourceId, setSourceId] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [loaded, setLoaded] = useState<LoadedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState<IngestAcceptedResponse | null>(null);
  const [history, setHistory] = useState<UploadHistoryItem[]>([]);

  useEffect(() => {
    setHistory(readHistory());
  }, []);

  const schemaEntries = useMemo(
    () => (loaded ? Object.entries(loaded.payload.data.schema) : []),
    [loaded]
  );

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    setSendError(null);
    setAccepted(null);
    setLoaded(null);

    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_CSV_BYTES) {
      setFileError('File is too large. Use a CSV smaller than 5 MB.');
      return;
    }

    const text = await file.text();
    const csv = parseCsv(text);

    if (csv.headers.length === 0 || csv.rows.length === 0) {
      setFileError('No data rows found. The file needs a header row and at least one data row.');
      return;
    }

    if (csv.rows.length > MAX_CSV_ROWS) {
      setFileError(`Too many rows. The limit is ${MAX_CSV_ROWS} rows in one upload.`);
      return;
    }

    const cleanName = file.name.replace(/\.csv$/i, '');
    const id = sourceId.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const name = sourceName.trim() || cleanName;

    if (!id) {
      setSourceId(id);
      setFileError('Enter a pipeline ID.');
      return;
    }

    setLoaded({
      name: file.name,
      rows: csv.rows,
      recordCount: csv.rows.length,
      payload: buildPayload(csv, id, name),
    });
  };

  const handleSend = async () => {
    if (!loaded) return;
    setSending(true);
    setSendError(null);
    setAccepted(null);
    try {
      const result = await ingestEvent(loaded.payload);
      setAccepted(result);
      const entry: UploadHistoryItem = {
        id: result.eventId,
        fileName: loaded.name,
        pipelineId: loaded.payload.sourceId,
        pipelineName: loaded.payload.sourceName,
        rows: loaded.recordCount,
        eventId: result.eventId,
        at: result.receivedAt,
      };
      const nextHistory = [entry, ...readHistory().filter((item) => item.eventId !== entry.eventId)].slice(
        0,
        HISTORY_LIMIT
      );
      setHistory(nextHistory);
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
      } catch {
        // History is a convenience only.
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['pipelines'] }),
        queryClient.invalidateQueries({ queryKey: ['overview'] }),
      ]);
    } catch (err) {
      const message = getApiErrorMessage(err, 'Could not send data to Ingestion. Check that the service is running.');
      setSendError(message);
    } finally {
      setSending(false);
    }
  };

  const handleReset = () => {
    setLoaded(null);
    setAccepted(null);
    setSendError(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (!canEditPipelines(user?.role)) {
    return (
      <PageContainer>
        <PageHeader title="Upload CSV" description="Send rows from a CSV file into DataSonar" />
        <div className="max-w-2xl rounded-2xl border border-line bg-surface px-5 py-4 text-sm text-ink-secondary">
          Your role can view data but not send events. Ask an admin for the editor role.
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title="Upload CSV"
        description="Turn a CSV file into a DataSonar event, score it, and watch it on the dashboard"
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="motion-rise rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">1. Pipeline details</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            The pipeline ID groups this data. Use the same ID to add more batches later.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Pipeline ID</span>
              <input
                type="text"
                value={sourceId}
                onChange={(event) => setSourceId(event.target.value)}
                placeholder="e.g. sales-csv"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Pipeline name</span>
              <input
                type="text"
                value={sourceName}
                onChange={(event) => setSourceName(event.target.value)}
                placeholder="e.g. Sales export"
                className={inputClass}
              />
            </label>
          </div>

          <h2 className="mt-7 text-base font-semibold tracking-[-0.01em] text-ink">2. Choose a CSV file</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            First row must be the column names. Comma, semicolon, tab, and pipe separators work. Max 5 MB and 5000 rows.
          </p>

          <label className="mt-4 flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-6 text-center transition-colors hover:border-accent/50">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-overlay text-ink-secondary">
              <Upload className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-medium text-ink">
              {loaded ? loaded.name : 'Click to select a CSV file'}
            </span>
            <span className="text-xs text-ink-muted">The file is read in your browser. Nothing is uploaded until you click Send.</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv,text/plain"
              onChange={handleFile}
              className="sr-only"
            />
          </label>

          {fileError && (
            <p className="mt-3 flex items-start gap-2 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {fileError}
            </p>
          )}

          {loaded && (
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-medium text-ink">
                  <FileSpreadsheet className="h-4 w-4 text-accent" aria-hidden="true" />
                  {loaded.recordCount} {loaded.recordCount === 1 ? 'row' : 'rows'} ready
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-medium text-ink-secondary underline-offset-2 hover:text-ink hover:underline"
                >
                  Choose another file
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {schemaEntries.map(([column, type]) => (
                  <span
                    key={column}
                    className="rounded-full border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-secondary"
                  >
                    {column}: {type}
                  </span>
                ))}
              </div>

              <div className="mt-3 max-h-72 overflow-auto rounded-2xl border border-line">
                <table className="w-full min-w-max text-left text-xs">
                  <thead className="sticky top-0 bg-canvas">
                    <tr>
                      {schemaEntries.map(([column]) => (
                        <th key={column} className="border-b border-line px-3 py-2 font-medium text-ink">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {loaded.rows.slice(0, 10).map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-b border-line/60 last:border-0">
                        {row.map((cell, cellIndex) => (
                          <td key={cellIndex} className="px-3 py-1.5 font-mono text-ink-secondary">
                            {cell === '' ? '—' : cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {loaded.recordCount > 10 && (
                <p className="mt-1.5 text-xs text-ink-muted">Showing the first 10 rows. All rows will be sent.</p>
              )}

              <button
                type="button"
                onClick={handleSend}
                disabled={sending}
                className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                {sending ? 'Sending...' : `Send ${loaded.recordCount} ${loaded.recordCount === 1 ? 'row' : 'rows'}`}
              </button>
            </div>
          )}

          {sendError && (
            <p className="mt-4 flex items-start gap-2 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {sendError}
            </p>
          )}
        </section>

        <section className="motion-rise h-fit rounded-3xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">How it works</h2>
          <ol className="mt-4 space-y-3 text-sm text-ink-secondary">
            <li>1. Your browser reads the CSV and guesses a type for each column.</li>
            <li>2. Empty cells become null. Bad values stay as text, so quality scoring can catch them.</li>
            <li>3. Rows go to Ingestion as one JSON event with <span className="font-mono text-xs">sourceType: file</span>.</li>
            <li>4. The Quality Engine scores the batch. It appears on Overview and Pipelines in a few seconds.</li>
          </ol>

          {history.length > 0 && (
            <div className="mt-7">
              <h2 className="text-base font-semibold tracking-[-0.01em] text-ink">Recent uploads</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Last {HISTORY_LIMIT} sends from this browser.
              </p>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-canvas">
                {history.map((item) => (
                  <li key={item.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-sm font-medium text-ink">{item.fileName}</p>
                      <span className="shrink-0 font-mono text-xs text-ink-secondary tabular-nums">
                        {item.rows} {item.rows === 1 ? 'row' : 'rows'}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                      {item.pipelineId} · {formatDateTime(item.at)}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {accepted && (
            <div className="mt-5 rounded-2xl border border-ok/25 bg-ok-soft px-4 py-3.5 text-sm text-ink">
              <p className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-ok" aria-hidden="true" />
                Event accepted
              </p>
              <dl className="mt-2 space-y-1 font-mono text-[11px] text-ink-secondary">
                <div className="flex gap-2">
                  <dt className="text-ink-muted">eventId</dt>
                  <dd className="break-all">{accepted.eventId}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-ink-muted">received</dt>
                  <dd>{formatDateTime(accepted.receivedAt)}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-ink-muted">time</dt>
                  <dd>{accepted.processingTimeMs} ms</dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium">
                <Link href="/pipelines" className="text-accent hover:underline">
                  Open pipelines
                </Link>
                <Link href="/overview" className="text-accent hover:underline">
                  Open overview
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
