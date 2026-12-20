import axios from 'axios';
import nodemailer from 'nodemailer';

import { EmailProvider } from '../src/providers/email.provider';
import { SlackProvider } from '../src/providers/slack.provider';
import { WebhookProvider } from '../src/providers/webhook.provider';

jest.mock('axios');
jest.mock('nodemailer');

const mockedAxios = axios as jest.Mocked<typeof axios>;
const mockedNodemailer = nodemailer as jest.Mocked<typeof nodemailer>;

const alert = {
  event_id: 'evt-1',
  source_id: 'source-1',
  pipeline_id: 'pipeline-1',
  detected_at: new Date().toISOString(),
  anomaly_types: ['quality'],
  severity: 'high' as const,
  summary: 'Quality drop',
  quality_score: 0.42,
  record_count: 120,
};

describe('providers', () => {
  beforeEach(() => {
    mockedAxios.post.mockResolvedValue({ data: { ok: true } } as never);
  });

  it('formats slack payload using blocks and sends to the rule destination', async () => {
    const provider = new SlackProvider();
    const sent = await provider.send(alert, 'https://hooks.slack.test/123');

    expect(sent).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://hooks.slack.test/123',
      expect.objectContaining({ blocks: expect.any(Array) }),
      expect.any(Object),
    );
  });

  it('posts raw alert to webhook destination', async () => {
    const provider = new WebhookProvider();
    const sent = await provider.send(alert, 'https://webhook.test/alerts');

    expect(sent).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://webhook.test/alerts',
      alert,
      expect.any(Object),
    );
  });

  it('sends email to the rule destination through the configured SMTP server', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: '1' });
    mockedNodemailer.createTransport.mockReturnValue({ sendMail } as never);

    const provider = new EmailProvider({
      smtpConnString: 'smtp://mailpit:1025',
      from: 'no-reply@datasonar.local',
    });
    const sent = await provider.send(alert, 'oncall@example.com');

    expect(sent).toBe(true);
    expect(mockedNodemailer.createTransport).toHaveBeenCalledWith('smtp://mailpit:1025');
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'no-reply@datasonar.local',
        to: 'oncall@example.com',
      }),
    );
  });

  it('throws when SMTP is not configured', async () => {
    const provider = new EmailProvider({ smtpConnString: undefined });
    await expect(provider.send(alert, 'oncall@example.com')).rejects.toThrow(
      'SMTP_CONN_STRING is not configured',
    );
  });
});
