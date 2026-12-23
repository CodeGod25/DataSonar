'use client';

import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Trash2 } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layout/Page';
import { MetricRulesSection } from '@/components/alerts/MetricRulesSection';
import { useAuth } from '@/hooks/useAuth';
import {
  createAlertConfig,
  deleteAlertConfig,
  getApiErrorMessage,
  listAlertConfigs,
  testAlertConfig,
  type AlertChannel,
  type AlertConfigItem,
  type AlertSeverity,
} from '@/lib/gateway';

const severities: AlertSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const channels: AlertChannel[] = ['EMAIL', 'SLACK', 'WEBHOOK'];

const destinationPlaceholder: Record<AlertChannel, string> = {
  EMAIL: 'oncall@company.com',
  SLACK: 'https://hooks.slack.com/services/...',
  WEBHOOK: 'https://hooks.company.com/datasonar',
};

const inputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

const severityTone: Record<AlertSeverity, string> = {
  LOW: 'bg-overlay text-ink-secondary',
  MEDIUM: 'bg-warn-soft text-warn',
  HIGH: 'bg-crit-soft text-crit',
  CRITICAL: 'bg-crit text-white',
};

export default function AlertSettingsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const configsQuery = useQuery({ queryKey: ['alert-configs'], queryFn: listAlertConfigs, retry: false });

  const [name, setName] = useState('');
  const [channel, setChannel] = useState<AlertChannel>('EMAIL');
  const [destination, setDestination] = useState('');
  const [selectedSeverities, setSelectedSeverities] = useState<AlertSeverity[]>(['HIGH', 'CRITICAL']);
  const [sourcesText, setSourcesText] = useState('');
  const [cooldown, setCooldown] = useState('15');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [ruleMessage, setRuleMessage] = useState<{
    id: string;
    tone: 'ok' | 'error';
    text: string;
  } | null>(null);

  const toggleSeverity = (severity: AlertSeverity) => {
    setSelectedSeverities((current) =>
      current.includes(severity)
        ? current.filter((item) => item !== severity)
        : [...current, severity]
    );
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);

    const cooldownNumber = Number(cooldown);
    if (!name.trim() || !destination.trim()) {
      setMessage({ tone: 'error', text: 'Name and destination are required.' });
      return;
    }
    if (!Number.isFinite(cooldownNumber) || cooldownNumber < 1 || cooldownNumber > 1440) {
      setMessage({ tone: 'error', text: 'Cooldown must be a number from 1 to 1440 minutes.' });
      return;
    }
    if (selectedSeverities.length === 0) {
      setMessage({ tone: 'error', text: 'Select at least one severity.' });
      return;
    }

    const sourceFilter = sourcesText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      await createAlertConfig({
        name: name.trim(),
        channel,
        destination: destination.trim(),
        severityFilter: selectedSeverities,
        sourceFilter,
        cooldownMinutes: Math.round(cooldownNumber),
      });
      setName('');
      setDestination('');
      setSourcesText('');
      setCooldown('15');
      await queryClient.invalidateQueries({ queryKey: ['alert-configs'] });
      setMessage({ tone: 'ok', text: 'Alert rule created.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not create alert rule.') });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setMessage(null);
    setDeletingId(id);
    try {
      await deleteAlertConfig(id);
      await queryClient.invalidateQueries({ queryKey: ['alert-configs'] });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not delete alert rule.') });
    } finally {
      setDeletingId(null);
    }
  };

  const handleTest = async (config: AlertConfigItem) => {
    setRuleMessage(null);
    setTestingId(config.id);
    try {
      const result = await testAlertConfig(config.id);
      setRuleMessage({ id: config.id, tone: 'ok', text: result.message });
    } catch (err) {
      setRuleMessage({
        id: config.id,
        tone: 'error',
        text: getApiErrorMessage(err, 'Could not send test alert.'),
      });
    } finally {
      setTestingId(null);
    }
  };

  const canEdit = user?.role === 'ADMIN' || user?.role === 'EDITOR';
  const configs = configsQuery.data || [];

  return (
    <PageContainer>
      <PageHeader title="Alert rules" description="Where alerts go, and which ones send" />

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-2">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">New rule</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {user?.role === 'VIEWER'
              ? 'You can view rules. Creating them needs the editor role.'
              : 'Rules route matching alerts to a destination.'}
          </p>

          <form onSubmit={handleCreate} className="mt-5 space-y-4">
            <div>
              <label htmlFor="rule-name" className="mb-1.5 block text-sm font-medium text-ink">
                Name
              </label>
              <input
                id="rule-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="On-call high severity"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="rule-channel" className="mb-1.5 block text-sm font-medium text-ink">
                Channel
              </label>
              <select
                id="rule-channel"
                value={channel}
                onChange={(event) => setChannel(event.target.value as AlertChannel)}
                className={`${inputClass} appearance-none`}
              >
                {channels.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rule-destination" className="mb-1.5 block text-sm font-medium text-ink">
                Destination
              </label>
              <input
                id="rule-destination"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder={destinationPlaceholder[channel]}
                className={inputClass}
              />
              {channel === 'SLACK' && (
                <p className="mt-1.5 text-xs text-ink-muted">
                  Paste a Slack incoming webhook URL. In Slack, create an app, turn on
                  Incoming Webhooks, and add one to your channel.{' '}
                  <a
                    href="https://api.slack.com/messaging/webhooks"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-accent underline-offset-2 hover:underline"
                  >
                    Slack webhook guide
                  </a>
                </p>
              )}
            </div>

            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-ink">Severities</legend>
              <div className="flex flex-wrap gap-2">
                {severities.map((severity) => {
                  const active = selectedSeverities.includes(severity);
                  return (
                    <button
                      key={severity}
                      type="button"
                      onClick={() => toggleSeverity(severity)}
                      aria-pressed={active}
                      className={
                        active
                          ? 'inline-flex h-9 items-center rounded-full border border-accent/40 bg-accent-soft px-4 font-mono text-xs text-accent'
                          : 'inline-flex h-9 items-center rounded-full border border-line bg-surface px-4 font-mono text-xs text-ink-secondary hover:border-ink/25'
                      }
                    >
                      {severity}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="rule-sources" className="mb-1.5 block text-sm font-medium text-ink">
                Source filter
              </label>
              <input
                id="rule-sources"
                value={sourcesText}
                onChange={(event) => setSourcesText(event.target.value)}
                placeholder="orders-stream, payments-cdc"
                className={inputClass}
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                Comma-separated pipeline names. Leave empty for all sources.
              </p>
            </div>

            <div>
              <label htmlFor="rule-cooldown" className="mb-1.5 block text-sm font-medium text-ink">
                Cooldown (minutes)
              </label>
              <input
                id="rule-cooldown"
                type="number"
                min={1}
                max={1440}
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
                className={inputClass}
              />
            </div>

            {message && (
              <p
                role={message.tone === 'error' ? 'alert' : 'status'}
                className={
                  message.tone === 'error'
                    ? 'rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit'
                    : 'rounded-2xl border border-ok/20 bg-ok-soft px-4 py-3 text-sm text-ok'
                }
              >
                {message.text}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create rule'}
            </button>
          </form>
        </section>

        <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-3">
          <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Configured rules</h2>

          {configsQuery.isLoading ? (
            <p className="mt-4 text-sm text-ink-muted">Loading rules...</p>
          ) : configsQuery.error ? (
            <p role="alert" className="mt-4 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
              {getApiErrorMessage(configsQuery.error, 'Could not load alert rules.')}
            </p>
          ) : configs.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
              No alert rules yet
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {configs.map((config: AlertConfigItem) => (
                <li key={config.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{config.name}</p>
                      <span className="rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                        {config.channel}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-ink-secondary">
                      {config.destination}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {config.severityFilter.map((severity) => (
                        <span
                          key={severity}
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${severityTone[severity]}`}
                        >
                          {severity}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-ink-muted">
                      {config.sourceFilter.length > 0
                        ? `Sources: ${config.sourceFilter.join(', ')}`
                        : 'All sources'}{' '}
                      · Cooldown {config.cooldownMinutes} min
                    </p>
                    {ruleMessage?.id === config.id && (
                      <p
                        role={ruleMessage.tone === 'error' ? 'alert' : 'status'}
                        className={
                          ruleMessage.tone === 'error'
                            ? 'mt-2 text-xs text-crit'
                            : 'mt-2 text-xs text-ok'
                        }
                      >
                        {ruleMessage.text}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleTest(config)}
                        disabled={testingId === config.id}
                        aria-label={`Send test alert for ${config.name}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        {testingId === config.id ? 'Sending...' : 'Send test'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(config.id)}
                      disabled={deletingId === config.id}
                      aria-label={`Delete ${config.name}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-crit/30 text-crit transition-colors hover:bg-crit-soft disabled:opacity-60"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="mt-10">
        <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">Alert rules on metrics</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Watch a pipeline value, such as quality score or record count, and send an alert when it crosses a threshold.
        </p>
      </div>
      <MetricRulesSection canEdit={canEdit} />
    </PageContainer>
  );
}
