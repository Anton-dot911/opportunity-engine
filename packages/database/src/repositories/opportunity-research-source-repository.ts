import { pool } from '../pool.js';

export type FetchedResearchSource = {
  opportunityId: string;
  researchId: string;
  sourceUrl: string;
  canonicalUrl: string;
  title: string | null;
  content: string;
  contentHash: string;
  language: string | null;
  metadata: Record<string, unknown>;
};

export class OpportunityResearchSourceRepository {
  async addFetched(input: FetchedResearchSource) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const research = await client.query(
        'SELECT id FROM opportunity_research WHERE id=$1 AND opportunity_id=$2 FOR UPDATE',
        [input.researchId, input.opportunityId],
      );
      if (!research.rows[0]) throw new Error('OPPORTUNITY_RESEARCH_NOT_FOUND');

      const existingLink = await client.query(
        `SELECT id, document_id FROM opportunity_research_sources
         WHERE opportunity_id=$1 AND (canonical_url=$2 OR content_hash=$3)
         LIMIT 1`,
        [input.opportunityId, input.canonicalUrl, input.contentHash],
      );
      if (existingLink.rows[0]) {
        await client.query('COMMIT');
        return { duplicate: true, sourceId: existingLink.rows[0].id, documentId: existingLink.rows[0].document_id };
      }

      const existingDocument = await client.query(
        'SELECT id FROM documents WHERE canonical_url=$1 OR content_hash=$2 ORDER BY collected_at DESC LIMIT 1',
        [input.canonicalUrl, input.contentHash],
      );
      let documentId: string;
      if (existingDocument.rows[0]) {
        documentId = existingDocument.rows[0].id;
      } else {
        const inserted = await client.query(
          `INSERT INTO documents
           (canonical_url,title,content,content_hash,language,processing_status,processing_completed_at,metadata)
           VALUES ($1,$2,$3,$4,$5,'processed',now(),$6::jsonb)
           RETURNING id`,
          [input.canonicalUrl,input.title,input.content,input.contentHash,input.language,JSON.stringify(input.metadata)],
        );
        documentId = inserted.rows[0].id;
      }
      const linked = await client.query(
        `INSERT INTO opportunity_research_sources
         (opportunity_id,research_id,document_id,source_url,canonical_url,title,content_hash,metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
         RETURNING id`,
        [input.opportunityId,input.researchId,documentId,input.sourceUrl,input.canonicalUrl,input.title,input.contentHash,JSON.stringify(input.metadata)],
      );
      await client.query('COMMIT');
      return { duplicate: false, sourceId: linked.rows[0].id, documentId };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async list(opportunityId: string) {
    const result = await pool.query(
      `SELECT s.id, s.research_id, s.document_id, s.source_url, s.canonical_url,
              s.title, s.content_hash, s.fetched_at, s.metadata
       FROM opportunity_research_sources s
       WHERE s.opportunity_id=$1
       ORDER BY s.fetched_at DESC, s.id ASC`,
      [opportunityId],
    );
    return result.rows;
  }
}
