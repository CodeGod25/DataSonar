import { Pool } from 'pg';

/**
 * Reads user account emails from the gateway database.
 * Used to send EMAIL alerts to every active user account.
 */
export class UserDirectory {
  private readonly pool: Pool;

  constructor(databaseUrl: string) {
    this.pool = new Pool({ connectionString: databaseUrl });
    this.pool.on('error', () => {
      // Idle client errors must not crash the service.
    });
  }

  async listActiveEmails(): Promise<string[]> {
    try {
      const result = await this.pool.query(
        `SELECT email FROM users WHERE status = 'ACTIVE' ORDER BY created_at ASC`
      );
      return result.rows
        .map((row) => String(row.email ?? '').trim())
        .filter((email) => email.length > 0);
    } catch {
      return [];
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
