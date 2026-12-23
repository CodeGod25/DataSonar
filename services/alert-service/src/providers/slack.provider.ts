import axios from 'axios';

import { AlertPayload } from '../schemas/alert.schema';
import { NotificationProvider } from './provider.interface';

export class SlackProvider implements NotificationProvider {
  // Optional fallback used when a rule has no destination set.
  constructor(private readonly defaultWebhookUrl?: string) {}

  async send(alert: AlertPayload, webhookUrl: string): Promise<boolean> {
    const target = webhookUrl?.trim() || this.defaultWebhookUrl?.trim();
    if (!target) {
      throw new Error('Slack destination is empty');
    }

    const text = `DataSonar Alert: ${alert.severity.toUpperCase()} on ${alert.source_id} - ${alert.summary}`;

    const blocks = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `DataSonar Alert: ${alert.severity.toUpperCase()}`,
        },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Source:* ${alert.source_id}` },
          { type: 'mrkdwn', text: `*Pipeline:* ${alert.pipeline_id}` },
          { type: 'mrkdwn', text: `*Anomalies:* ${alert.anomaly_types.join(', ')}` },
          { type: 'mrkdwn', text: `*Quality:* ${alert.quality_score}` },
        ],
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Summary:* ${alert.summary}`,
        },
      },
    ];

    await axios.post(target, { text, blocks }, { timeout: 10000 });
    return true;
  }
}
