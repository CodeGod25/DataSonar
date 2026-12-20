import axios from 'axios';

import { AlertPayload } from '../schemas/alert.schema';
import { NotificationProvider } from './provider.interface';

export class WebhookProvider implements NotificationProvider {
  async send(alert: AlertPayload, url: string): Promise<boolean> {
    if (!url) {
      throw new Error('Webhook destination is empty');
    }
    await axios.post(url, alert, {
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
        'X-DataSonar-Event': 'alert',
      },
    });
    return true;
  }
}
