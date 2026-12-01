import { createHash } from 'node:crypto';
import { pool } from '../pool.js';

export type ManualIngestionResult = {
  sourceId: string;
  documentId: string;
  duplicate: boolean;
  processingStatus: 'pending' | 'processed';
};

export class ManualIngestionRepository {
  async linkToOpportunity(input: { opportunityId: string; documentId: string }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const documentResult = await client.query(
        `SELECT d.id, d.canonical_url, d.title, d.content_hash, d.metadata,
                d.processing_status, s.locator, s.type AS source_type
         FROM documents d LEFT JOIN sources s ON s.id = d.source_id
         WHERE d.id = $1 FOR UPDATE OF d`,
        [input.documentId],
      );
      const document = documentResult.rows[0];
      if (!document) throw Object.assign(new Error('DOCUMENT_NOT_FOUND'), { code: 'DOCUMENT_NOT_FOUND' });
      if (document.processing_status !== 'processed' || !document.content_hash) {
        throw Object.assign(new Error('DOCUMENT_NOT_PROCESSED'), { code: 'DOCUMENT_NOT_PROCESSED' });
      }

      const researchInsert = await client.query(
        `INSERT INTO opportunity_research (opportunity_id, questions)
         SELECT id, '[]'::jsonb FROM opportunities WHERE id = $1
         ON CONFLICT (opportunity_id) DO NOTHING
         RETURNING id`,
        [input.opportunityId],
      );
      const researchResult = researchInsert.rows[0]
        ? researchInsert
        : await client.query('SELECT id FROM opportunity_research WHERE opportunity_id = $1', [input.opportunityId]);
      const researchId = researchResult.rows[0]?.id as string | undefined;
      if (!researchId) throw Object.assign(new Error('OPPORTUNITY_NOT_FOUND'), { code: 'OPPORTUNITY_NOT_FOUND' });

      const existing = await client.query(
        `SELECT id, document_id FROM opportunity_research_sources
         WHERE opportunity_id = $1 AND (document_id = $2 OR content_hash = $3) LIMIT 1`,
        [input.opportunityId, input.documentId, document.content_hash],
      );
      if (existing.rows[0]) {
        await client.query('COMMIT');
        return { duplicate: true, sourceId: existing.rows[0].id, documentId: existing.rows[0].document_id, researchId };
      }

      const fallbackLocator = document.locator ?? `document://sha256/${document.content_hash}`;
      const sourceUrl = document.canonical_url ?? fallbackLocator;
      const linked = await client.query(
        `INSERT INTO opportunity_research_sources
         (opportunity_id, research_id, document_id, source_url, canonical_url, title, content_hash, metadata)
         VALUES ($1,$2,$3,$4,$4,$5,$6,$7::jsonb)
         RETURNING id`,
        [input.opportunityId, researchId, input.documentId, sourceUrl, document.title, document.content_hash,
          JSON.stringify({ linkType: 'operator_linked_document', sourceType: document.source_type, provenance: document.metadata })],
      );
      await client.query('COMMIT');
      return { duplicate: false, sourceId: linked.rows[0].id, documentId: input.documentId, researchId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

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
