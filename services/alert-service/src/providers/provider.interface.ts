import { AlertPayload } from '../schemas/alert.schema';

export interface NotificationProvider {
  send(alert: AlertPayload, destination: string): Promise<boolean>;
}
