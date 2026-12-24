'use client';

import type { AlertChannel, AlertSeverity } from '@/lib/gateway';

export const ALERT_CHANNELS: AlertChannel[] = ['EMAIL', 'SLACK', 'WEBHOOK'];

export const alertInputClass =
  'h-11 w-full rounded-full border border-line bg-canvas px-4 text-sm text-ink outline-none transition-colors placeholder:text-ink-muted hover:border-ink/20 focus:border-accent/60';

export const alertSeverityTone: Record<AlertSeverity, string> = {
  LOW: 'bg-overlay text-ink-secondary',
  MEDIUM: 'bg-warn-soft text-warn',
  HIGH: 'bg-crit-soft text-crit',
  CRITICAL: 'bg-crit text-white',
};

const destinationPlaceholder: Record<AlertChannel, string> = {
  EMAIL: 'My account email (leave empty)',
  SLACK: 'https://hooks.slack.com/services/...',
  WEBHOOK: 'https://hooks.company.com/datasonar',
};

interface ChannelSelectProps {
  id: string;
  channel: AlertChannel;
  onChange: (channel: AlertChannel) => void;
}

export function AlertChannelSelect({ id, channel, onChange }: ChannelSelectProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        Channel
      </label>
      <select
        id={id}
        value={channel}
        onChange={(event) => onChange(event.target.value as AlertChannel)}
        className={`${alertInputClass} appearance-none`}
      >
        {ALERT_CHANNELS.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </div>
  );
}

interface DestinationFieldProps {
  id: string;
  channel: AlertChannel;
  destination: string;
  onChange: (destination: string) => void;
}

export function AlertDestinationField({ id, channel, destination, onChange }: DestinationFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        Destination
      </label>
      <input
        id={id}
        value={destination}
        onChange={(event) => onChange(event.target.value)}
        placeholder={destinationPlaceholder[channel]}
        className={alertInputClass}
      />
      {channel === 'EMAIL' && (
        <p className="mt-1.5 text-xs text-ink-muted">
          Leave empty to email your own account email. Or type one or more emails,
          separated by commas.
        </p>
      )}
      {channel === 'SLACK' && (
        <p className="mt-1.5 text-xs text-ink-muted">
          Paste a Slack incoming webhook URL. In Slack, create an app, turn on Incoming
          Webhooks, and add one to your channel.{' '}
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
  );
}
