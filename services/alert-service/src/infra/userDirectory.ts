import { Pool } from 'pg';

const UUID_PATTERN = /^[0-9a-fA-F-]{36}$/;

/**
 * Reads user account emails from the gateway database.
 * Used to send EMAIL alerts to the account that owns the rule.
 */
export class UserDirectory {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
    this.pool.on('error', () => {
      // Idle client errors must not crash the service.
    });
  }

  async findActiveEmail(userId: string): Promise<string | null> {
    if (!UUID_PATTERN.test(userId)) {
      return null;
    }
    try {
      const result = await this.pool.query(
        `SELECT email FROM users WHERE id = $1 AND status = 'ACTIVE'`,
        [userId]
      );
      const email = String(result.rows[0]?.email ?? '').trim();
      return email.length > 0 ? email : null;
    } catch {
      return null;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
