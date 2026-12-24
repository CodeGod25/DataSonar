export interface DestinationRule {
  channel: 'EMAIL' | 'SLACK' | 'WEBHOOK';
  destination: string;
  userId?: string;
}

export type ResolveDestination = (rule: DestinationRule) => Promise<string>;

export interface AccountEmailSource {
  findActiveEmail(userId: string): Promise<string | null>;
}

/**
 * Picks the real destination for a rule when an alert is sent.
 *
 * EMAIL rules with an empty destination go to the account email of the rule
 * owner, so each user gets only their own alerts.
 * EMAIL rules with a destination use it as typed (one or more emails).
 * Other channels always use the destination as typed.
 */
export class DestinationResolver {
  constructor(private readonly source: AccountEmailSource) {}

  async resolve(rule: DestinationRule): Promise<string> {
    const destination = (rule.destination ?? '').trim();
    if (rule.channel !== 'EMAIL' || destination) {
      return destination;
    }
    const ownerId = (rule.userId ?? '').trim();
    if (!ownerId) {
      throw new Error('Rule owner account is missing');
    }
    const email = await this.source.findActiveEmail(ownerId);
    if (!email) {
      throw new Error('No active account email found for the rule owner');
    }
    return email;
  }
}
