export interface DestinationRule {
  channel: 'EMAIL' | 'SLACK' | 'WEBHOOK';
  destination: string;
}

export type ResolveDestination = (rule: DestinationRule) => Promise<string>;

export interface ActiveEmailSource {
  listActiveEmails(): Promise<string[]>;
}

/**
 * Picks the real destination for a rule when an alert is sent.
 *
 * EMAIL rules with an empty destination go to every active user account,
 * so any user who has an account gets the alert at their own email.
 * EMAIL rules with a destination use it as typed (one or more emails).
 * Other channels always use the destination as typed.
 */
export class DestinationResolver {
  constructor(private readonly source: ActiveEmailSource) {}

  async resolve(rule: DestinationRule): Promise<string> {
    const destination = (rule.destination ?? '').trim();
    if (rule.channel !== 'EMAIL' || destination) {
      return destination;
    }
    const emails = await this.source.listActiveEmails();
    if (emails.length === 0) {
      throw new Error('No active user accounts found');
    }
    return emails.join(', ');
  }
}
