'use client';

import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Trash2 } from 'lucide-react';
import {
  createMetricAlertRule,
  deleteMetricAlertRule,
  getApiErrorMessage,
  listMetricAlertRules,
  testMetricAlertRule,
  type AlertChannel,
  type AlertSeverity,
  type MetricAlertRuleItem,
  type MetricRuleComparator,
  type MetricRuleMetric,
} from '@/lib/gateway';

const severities: AlertSeverity[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const channels: AlertChannel[] = ['EMAIL', 'SLACK', 'WEBHOOK'];

const metricOptions: Array<{ value: MetricRuleMetric; label: string }> = [
  { value: 'quality_score', label: 'Quality score (0-100)' },
  { value: 'record_count', label: 'Records in window' },
  { value: 'anomaly_count', label: 'Anomalies in window' },
  { value: 'no_events', label: 'No events received' },
];

const metricLabels: Record<MetricRuleMetric, string> = {
  quality_score: 'quality score',
  record_count: 'records',
  anomaly_count: 'anomalies',
  no_events: 'no events',
};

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

function describeCondition(rule: MetricAlertRuleItem): string {
  const label = metricLabels[rule.metric] ?? rule.metric;
  if (rule.metric === 'no_events') {
    return `no events for ${rule.windowMinutes} min`;
  }
  const word = rule.comparator === 'lt' ? 'below' : 'above';
  return `${label} ${word} ${rule.threshold} in ${rule.windowMinutes} min`;
}

export function MetricRulesSection({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const rulesQuery = useQuery({
    queryKey: ['metric-alert-rules'],
    queryFn: listMetricAlertRules,
    retry: false,
  });

  const [name, setName] = useState('');
  const [pipeline, setPipeline] = useState('');
  const [metric, setMetric] = useState<MetricRuleMetric>('quality_score');
  const [comparator, setComparator] = useState<MetricRuleComparator>('lt');
  const [threshold, setThreshold] = useState('70');
  const [windowMinutes, setWindowMinutes] = useState('15');
  const [severity, setSeverity] = useState<AlertSeverity>('HIGH');
  const [channel, setChannel] = useState<AlertChannel>('EMAIL');
  const [destination, setDestination] = useState('');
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

  const needsThreshold = metric !== 'no_events';

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);

    if (!name.trim() || !destination.trim()) {
      setMessage({ tone: 'error', text: 'Name and destination are required.' });
      return;
    }
    const windowNumber = Number(windowMinutes);
    if (!Number.isFinite(windowNumber) || windowNumber < 1 || windowNumber > 1440) {
      setMessage({ tone: 'error', text: 'Window must be a number from 1 to 1440 minutes.' });
      return;
    }
    const cooldownNumber = Number(cooldown);
    if (!Number.isFinite(cooldownNumber) || cooldownNumber < 1 || cooldownNumber > 1440) {
      setMessage({ tone: 'error', text: 'Cooldown must be a number from 1 to 1440 minutes.' });
      return;
    }
    const thresholdNumber = Number(threshold);
    if (needsThreshold && !Number.isFinite(thresholdNumber)) {
      setMessage({ tone: 'error', text: 'Threshold must be a number.' });
      return;
    }

    setSubmitting(true);
    try {
      await createMetricAlertRule({
        name: name.trim(),
        pipeline: pipeline.trim(),
        metric,
        comparator: needsThreshold ? comparator : 'lt',
        threshold: needsThreshold ? thresholdNumber : 0,
        windowMinutes: Math.round(windowNumber),
        severity,
        channel,
        destination: destination.trim(),
        cooldownMinutes: Math.round(cooldownNumber),
      });
      setName('');
      setPipeline('');
      setDestination('');
      setThreshold('70');
      setWindowMinutes('15');
      setCooldown('15');
      await queryClient.invalidateQueries({ queryKey: ['metric-alert-rules'] });
      setMessage({ tone: 'ok', text: 'Metric rule created.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not create metric rule.') });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setMessage(null);
    setDeletingId(id);
    try {
      await deleteMetricAlertRule(id);
      await queryClient.invalidateQueries({ queryKey: ['metric-alert-rules'] });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Could not delete metric rule.') });
    } finally {
      setDeletingId(null);
    }
  };

  const handleTest = async (rule: MetricAlertRuleItem) => {
    setRuleMessage(null);
    setTestingId(rule.id);
    try {
      const result = await testMetricAlertRule(rule.id);
      setRuleMessage({ id: rule.id, tone: 'ok', text: result.message });
    } catch (err) {
      setRuleMessage({
        id: rule.id,
        tone: 'error',
        text: getApiErrorMessage(err, 'Could not send test alert.'),
      });
    } finally {
      setTestingId(null);
    }
  };

  const rules = rulesQuery.data || [];

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-5">
      <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-2">
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">New metric rule</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          {canEdit
            ? 'Checks a pipeline value on a timer and sends an alert when it crosses the threshold.'
            : 'You can view metric rules. Creating them needs the editor role.'}
        </p>

        <form onSubmit={handleCreate} className="mt-5 space-y-4" noValidate>
          <div>
            <label htmlFor="metric-rule-name" className="mb-1.5 block text-sm font-medium text-ink">
              Name
            </label>
            <input
              id="metric-rule-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Orders quality below 70"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="metric-rule-pipeline" className="mb-1.5 block text-sm font-medium text-ink">
              Pipeline name
            </label>
            <input
              id="metric-rule-pipeline"
              value={pipeline}
              onChange={(event) => setPipeline(event.target.value)}
              placeholder="orders-db"
              className={`${inputClass} font-mono`}
            />
            <p className="mt-1.5 text-xs text-ink-muted">
              Source ID of one pipeline. Leave empty to check all pipelines.
            </p>
          </div>

          <div>
            <label htmlFor="metric-rule-metric" className="mb-1.5 block text-sm font-medium text-ink">
              Metric
            </label>
            <select
              id="metric-rule-metric"
              value={metric}
              onChange={(event) => setMetric(event.target.value as MetricRuleMetric)}
              className={`${inputClass} appearance-none`}
            >
              {metricOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          {needsThreshold && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="metric-rule-comparator" className="mb-1.5 block text-sm font-medium text-ink">
                  Condition
                </label>
                <select
                  id="metric-rule-comparator"
                  value={comparator}
                  onChange={(event) => setComparator(event.target.value as MetricRuleComparator)}
                  className={`${inputClass} appearance-none`}
                >
                  <option value="lt">Below threshold</option>
                  <option value="gt">Above threshold</option>
                </select>
              </div>
              <div>
                <label htmlFor="metric-rule-threshold" className="mb-1.5 block text-sm font-medium text-ink">
                  Threshold
                </label>
                <input
                  id="metric-rule-threshold"
                  value={threshold}
                  onChange={(event) => setThreshold(event.target.value)}
                  inputMode="decimal"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="metric-rule-window" className="mb-1.5 block text-sm font-medium text-ink">
                Window (minutes)
              </label>
              <input
                id="metric-rule-window"
                value={windowMinutes}
                onChange={(event) => setWindowMinutes(event.target.value)}
                inputMode="numeric"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="metric-rule-cooldown" className="mb-1.5 block text-sm font-medium text-ink">
                Cooldown (minutes)
              </label>
              <input
                id="metric-rule-cooldown"
                value={cooldown}
                onChange={(event) => setCooldown(event.target.value)}
                inputMode="numeric"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="metric-rule-severity" className="mb-1.5 block text-sm font-medium text-ink">
                Severity
              </label>
              <select
                id="metric-rule-severity"
                value={severity}
                onChange={(event) => setSeverity(event.target.value as AlertSeverity)}
                className={`${inputClass} appearance-none`}
              >
                {severities.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="metric-rule-channel" className="mb-1.5 block text-sm font-medium text-ink">
                Channel
              </label>
              <select
                id="metric-rule-channel"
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
          </div>

          <div>
            <label htmlFor="metric-rule-destination" className="mb-1.5 block text-sm font-medium text-ink">
              Destination
            </label>
            <input
              id="metric-rule-destination"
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
            disabled={submitting || !canEdit}
            className="inline-flex h-11 items-center rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? 'Creating...' : 'Create metric rule'}
          </button>
        </form>
      </section>

      <section className="motion-rise rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-7 lg:col-span-3">
        <h2 className="text-lg font-semibold tracking-[-0.01em] text-ink">Metric rules</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Checked every minute by the alert service. Fired alerts appear in the delivery log.
        </p>

        {rulesQuery.isLoading ? (
          <p className="mt-4 text-sm text-ink-muted">Loading metric rules...</p>
        ) : rulesQuery.error ? (
          <p role="alert" className="mt-4 rounded-2xl border border-crit/20 bg-crit-soft px-4 py-3 text-sm text-crit">
            {getApiErrorMessage(rulesQuery.error, 'Could not load metric rules.')}
          </p>
        ) : rules.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-line-strong bg-canvas px-4 py-8 text-center text-sm text-ink-muted">
            No metric rules yet
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {rules.map((rule) => (
              <li key={rule.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-ink">{rule.name}</p>
                    <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${severityTone[rule.severity]}`}>
                      {rule.severity}
                    </span>
                    <span className="rounded-full bg-overlay px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                      {rule.channel}
                    </span>
                  </div>
                  <p className="mt-1 break-all font-mono text-xs text-ink-secondary">
                    {rule.pipeline || 'all pipelines'} · {describeCondition(rule)}
                  </p>
                  <p className="mt-1 break-all text-xs text-ink-muted">
                    {rule.destination} · Cooldown {rule.cooldownMinutes} min
                  </p>
                  {ruleMessage?.id === rule.id && (
                    <p
                      role={ruleMessage.tone === 'error' ? 'alert' : 'status'}
                      className={ruleMessage.tone === 'error' ? 'mt-2 text-xs text-crit' : 'mt-2 text-xs text-ok'}
                    >
                      {ruleMessage.text}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleTest(rule)}
                      disabled={testingId === rule.id}
                      aria-label={`Send test alert for ${rule.name}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/15 bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98] disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {testingId === rule.id ? 'Sending...' : 'Send test'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(rule.id)}
                    disabled={deletingId === rule.id}
                    aria-label={`Delete ${rule.name}`}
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
  );
}
