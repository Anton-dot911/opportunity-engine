import { createHash } from 'node:crypto';
import { pool } from '../pool.js';

export type ManualIngestionResult = {
  sourceId: string;
  documentId: string;
  duplicate: boolean;
  processingStatus: 'pending' | 'processed';
};

export class ManualIngestionRepository {
  async addUrl(input: { name: string; url: string }): Promise<ManualIngestionResult> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const source = await client.query(
        `INSERT INTO sources (name, type, locator)
         VALUES ($1, 'url', $2)
         ON CONFLICT (type, locator) DO UPDATE SET name = EXCLUDED.name, updated_at = now()
         RETURNING id`,
        [input.name, input.url],
      );
      const sourceId = source.rows[0].id as string;
      const inserted = await client.query(
        `INSERT INTO documents (source_id, canonical_url, title, metadata, processing_status)
         VALUES ($1, $2, $3, $4::jsonb, 'pending')
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [sourceId, input.url, input.name, JSON.stringify({
          provenance: { kind: 'operator_url', submittedUrl: input.url, receivedAt: new Date().toISOString() },
        })],
      );
      const document = inserted.rows[0] ?? (await client.query(
        'SELECT id FROM documents WHERE source_id = $1 AND canonical_url = $2 LIMIT 1',
        [sourceId, input.url],
      )).rows[0];
      await client.query('COMMIT');
      return {
        sourceId,
        documentId: document.id as string,
        duplicate: inserted.rowCount === 0,
        processingStatus: 'pending',
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async addUpload(input: { name: string; fileName: string; mimeType: string; content: string }): Promise<ManualIngestionResult> {
    const contentHash = createHash('sha256').update(input.content, 'utf8').digest('hex');
    const locator = `upload://sha256/${contentHash}`;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const source = await client.query(
        `INSERT INTO sources (name, type, locator)
         VALUES ($1, 'upload', $2)
         ON CONFLICT (type, locator) DO UPDATE SET name = EXCLUDED.name, updated_at = now()
         RETURNING id`,
        [input.name, locator],
      );
      const sourceId = source.rows[0].id as string;
      const inserted = await client.query(
        `INSERT INTO documents
           (source_id, title, content, content_hash, metadata, processing_status, processing_completed_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, 'processed', now())
         ON CONFLICT DO NOTHING
         RETURNING id`,
        [sourceId, input.fileName, input.content, contentHash, JSON.stringify({
          provenance: { kind: 'operator_upload', fileName: input.fileName, mimeType: input.mimeType, receivedAt: new Date().toISOString() },
          extraction: { method: 'plain_text', version: 1 },
        })],
      );
      const document = inserted.rows[0] ?? (await client.query(
        'SELECT id FROM documents WHERE source_id = $1 AND content_hash = $2 LIMIT 1',
        [sourceId, contentHash],
      )).rows[0];
      await client.query('COMMIT');
      return {
        sourceId,
        documentId: document.id as string,
        duplicate: inserted.rowCount === 0,
        processingStatus: 'processed',
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
