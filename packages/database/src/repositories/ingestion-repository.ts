import { pool } from '../pool.js';

export type IngestionRunStatus = 'running' | 'succeeded' | 'failed';

export type IngestionRunRecord = {
  id: string;
  sourceId: string;
  status: string;
  startedAt: string | null;
  finishedAt: string | null;
  itemsSeen: number;
  itemsCreated: number;
  errorSummary: string | null;
  metadata: Record<string, unknown>;
};

export class IngestionRepository {
  async createRun(
    sourceId: string,
    trigger: 'manual' | 'scheduled' = 'manual',
  ): Promise<string> {
    const result = await pool.query(
      `INSERT INTO ingestion_runs (source_id, status, started_at, metadata)
       VALUES ($1, 'running', now(), $2::jsonb)
       RETURNING id`,
      [sourceId, JSON.stringify({ trigger })],
    );
    return result.rows[0].id as string;
  }

  async listRuns(sourceId: string, limit = 20): Promise<IngestionRunRecord[]> {
    const result = await pool.query(
      `SELECT id, source_id, status, started_at, finished_at, items_seen,
              items_created, error_summary, metadata
       FROM ingestion_runs
       WHERE source_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [sourceId, Math.max(1, Math.min(limit, 50))],
    );

    return result.rows.map((row) => ({
      id: row.id as string,
      sourceId: row.source_id as string,
      status: row.status as string,
      startedAt: row.started_at ? (row.started_at as Date).toISOString() : null,
      finishedAt: row.finished_at ? (row.finished_at as Date).toISOString() : null,
      itemsSeen: row.items_seen as number,
      itemsCreated: row.items_created as number,
      errorSummary: row.error_summary as string | null,
      metadata: row.metadata as Record<string, unknown>,
    }));
  }

  async saveDocument(input: {
    sourceId: string;
    canonicalUrl: string;
    title: string | null;
    content: string | null;
    contentHash: string;
    publishedAt: Date | null;
    metadata: Record<string, unknown>;
  }): Promise<boolean> {
    const result = await pool.query(
      `INSERT INTO documents
         (source_id, canonical_url, title, content, content_hash, published_at, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [
        input.sourceId,
        input.canonicalUrl,
        input.title,
        input.content,
        input.contentHash,
        input.publishedAt,
        JSON.stringify(input.metadata),
      ],
    );
    return Boolean(result.rowCount);
  }

  async finishRun(input: {
    runId: string;
    status: Exclude<IngestionRunStatus, 'running'>;
    itemsSeen: number;
    itemsCreated: number;
    errorSummary?: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await pool.query(
      `UPDATE ingestion_runs
       SET status = $2,
           finished_at = now(),
           items_seen = $3,
           items_created = $4,
           error_summary = $5,
           metadata = metadata || $6::jsonb
       WHERE id = $1`,
      [
        input.runId,
        input.status,
        input.itemsSeen,
        input.itemsCreated,
        input.errorSummary ?? null,
        JSON.stringify(input.metadata ?? {}),
      ],
    );
  }
}
