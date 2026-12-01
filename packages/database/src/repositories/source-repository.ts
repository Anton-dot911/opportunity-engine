import { pool } from '../pool.js';

export type SourceType = 'url' | 'rss' | 'atom' | 'upload' | 'api';

export type SourceRecord = {
  id: string;
  name: string;
  type: SourceType;
  locator: string;
  enabled: boolean;
  createdAt: string;
  pollingIntervalSeconds: number | null;
  nextPollAt: string | null;
};

export type DueSource = Pick<
  SourceRecord,
  'id' | 'name' | 'type' | 'locator' | 'pollingIntervalSeconds'
>;

function mapSource(row: Record<string, unknown>): SourceRecord {
  return {
    id: row.id as string,
    name: row.name as string,
    type: row.type as SourceType,
    locator: row.locator as string,
    enabled: row.enabled as boolean,
    createdAt: (row.created_at as Date).toISOString(),
    pollingIntervalSeconds: row.polling_interval_seconds as number | null,
    nextPollAt: row.next_poll_at ? (row.next_poll_at as Date).toISOString() : null,
  };
}

export class SourceRepository {
  async list(): Promise<SourceRecord[]> {
    const result = await pool.query(
      `SELECT id, name, type, locator, enabled, created_at,
              polling_interval_seconds, next_poll_at
       FROM sources
       ORDER BY created_at DESC
       LIMIT 100`,
    );
    return result.rows.map((row) => mapSource(row));
  }

  async getById(id: string): Promise<SourceRecord | null> {
    const result = await pool.query(
      `SELECT id, name, type, locator, enabled, created_at,
              polling_interval_seconds, next_poll_at
       FROM sources
       WHERE id = $1
       LIMIT 1`,
      [id],
    );
    return result.rows[0] ? mapSource(result.rows[0]) : null;
  }

  async create(input: {
    name: string;
    type: SourceType;
    locator: string;
    pollingIntervalSeconds?: number | null | undefined;
  }): Promise<SourceRecord> {
    const result = await pool.query(
      `INSERT INTO sources (name, type, locator, polling_interval_seconds, next_poll_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $4::integer IS NULL THEN NULL ELSE now() END)
       RETURNING id, name, type, locator, enabled, created_at,
                 polling_interval_seconds, next_poll_at`,
      [input.name, input.type, input.locator, input.pollingIntervalSeconds ?? null],
    );
    return mapSource(result.rows[0]);
  }

  async claimDueSources(limit = 5): Promise<DueSource[]> {
    const result = await pool.query(
      `WITH due AS (
         SELECT id
         FROM sources
         WHERE enabled = TRUE
           AND type IN ('rss', 'atom')
           AND polling_interval_seconds IS NOT NULL
           AND next_poll_at <= now()
         ORDER BY next_poll_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE sources AS source
       SET next_poll_at = now() + make_interval(secs => source.polling_interval_seconds)
       FROM due
       WHERE source.id = due.id
       RETURNING source.id, source.name, source.type, source.locator,
                 source.polling_interval_seconds`,
      [Math.max(1, Math.min(limit, 20))],
    );

    return result.rows.map((row) => ({
      id: row.id as string,
      name: row.name as string,
      type: row.type as SourceType,
      locator: row.locator as string,
      pollingIntervalSeconds: row.polling_interval_seconds as number,
    }));
  }

  async completeScheduledAttempt(sourceId: string, succeeded: boolean): Promise<void> {
    if (succeeded) {
      await pool.query(
        `UPDATE sources
         SET scheduled_failure_count = 0,
             next_poll_at = now() + make_interval(secs => polling_interval_seconds)
         WHERE id = $1
           AND polling_interval_seconds IS NOT NULL`,
        [sourceId],
      );
      return;
    }

    await pool.query(
      `UPDATE sources
       SET scheduled_failure_count = scheduled_failure_count + 1,
           next_poll_at = now() + make_interval(mins =>
             LEAST(60, 5 * power(2, LEAST(scheduled_failure_count, 4)))::integer)
       WHERE id = $1
         AND polling_interval_seconds IS NOT NULL`,
      [sourceId],
    );
  }
}
