import { pool } from '../pool.js';
type EntityExtraction = {
  entities: Array<{ name: string; normalizedName: string; evidenceExcerpt: string; confidence: number; dedupKey: string }>;
  relationships: Array<{ subjectName: string; objectName: string; predicate: 'acquired' | 'partnered_with'; evidenceExcerpt: string; confidence: number; dedupKey: string }>;
};

export type EntitySourceDocument = { id: string; content: string };
export type EntityMatchEvidence = {
  mentionId: string;
  documentId: string;
  excerpt: string;
  createdAt: string;
};
export type EntityMatchCandidate = {
  id: string;
  left_entity_id: string;
  left_entity_name: string;
  right_entity_id: string;
  right_entity_name: string;
  normalized_core_name: string;
  match_rule: 'same_name_without_legal_suffix';
  left_evidence: EntityMatchEvidence[];
  right_evidence: EntityMatchEvidence[];
  review_status: 'pending' | 'rejected' | 'merged';
  created_at: string;
};

export class EntityRepository {
  async claimDocuments(limit = 10): Promise<EntitySourceDocument[]> {
    const result = await pool.query(
      `WITH claimed AS (
         SELECT id FROM documents
         WHERE processing_status = 'processed'
           AND (entity_processing_status IN ('pending', 'failed') OR (entity_processing_status = 'processing' AND entity_processing_started_at < now() - interval '15 minutes'))
           AND content IS NOT NULL AND length(trim(content)) > 0
         ORDER BY processing_completed_at ASC NULLS FIRST
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       )
       UPDATE documents d
       SET entity_processing_status = 'processing',
           entity_processing_started_at = now(),
           entity_processing_error = NULL
       FROM claimed
       WHERE d.id = claimed.id
       RETURNING d.id, d.content`,
      [Math.max(1, Math.min(100, Math.floor(limit)))],
    );
    return result.rows as EntitySourceDocument[];
  }

  async saveExtraction(documentId: string, extraction: EntityExtraction): Promise<{ entitiesCreated: number; mentionsCreated: number; relationshipsCreated: number }> {
    const ids = new Map<string, string>();
    let entitiesCreated = 0;
    let mentionsCreated = 0;
    let relationshipsCreated = 0;
    for (const item of extraction.entities) {
      const entity = await pool.query(
        `INSERT INTO entities (entity_type, canonical_name, normalized_name)
         VALUES ('organization', $1, $2)
         ON CONFLICT (entity_type, normalized_name) DO UPDATE SET updated_at = now()
         RETURNING id, (xmax = 0) AS inserted`,
        [item.name, item.normalizedName],
      );
      const row = entity.rows[0] as { id: string; inserted: boolean };
      ids.set(item.normalizedName, row.id);
      if (row.inserted) entitiesCreated += 1;
      await pool.query(
        `INSERT INTO entity_aliases (entity_id, alias, normalized_alias)
         VALUES ($1, $2, $3) ON CONFLICT (entity_id, normalized_alias) DO NOTHING`,
        [row.id, item.name, item.normalizedName],
      );
      const mention = await pool.query(
        `INSERT INTO entity_mentions (entity_id, document_id, mention_text, evidence_excerpt, confidence, extraction_method, dedup_key)
         VALUES ($1, $2, $3, $4, $5, 'heuristic-org-suffix-v1', $6)
         ON CONFLICT (dedup_key) DO NOTHING RETURNING id`,
        [row.id, documentId, item.name, item.evidenceExcerpt, item.confidence, item.dedupKey],
      );
      mentionsCreated += mention.rowCount ?? 0;
    }
    for (const relation of extraction.relationships) {
      const subjectId = ids.get(relation.subjectName.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
      const objectId = ids.get(relation.objectName.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim());
      if (!subjectId || !objectId) continue;
      const inserted = await pool.query(
        `INSERT INTO entity_relationships (subject_entity_id, predicate, object_entity_id, document_id, evidence_excerpt, confidence, extraction_method, dedup_key)
         VALUES ($1, $2, $3, $4, $5, $6, 'heuristic-relation-v1', $7)
         ON CONFLICT (dedup_key) DO NOTHING RETURNING id`,
        [subjectId, relation.predicate, objectId, documentId, relation.evidenceExcerpt, relation.confidence, relation.dedupKey],
      );
      relationshipsCreated += inserted.rowCount ?? 0;
    }
    return { entitiesCreated, mentionsCreated, relationshipsCreated };
  }

  async completeDocument(id: string): Promise<void> {
    await pool.query(
      `UPDATE documents SET entity_processing_status = 'processed',
       entity_processing_started_at = NULL, entity_processing_completed_at = now(),
       entity_processing_error = NULL WHERE id = $1`,
      [id],
    );
  }

  async failDocument(id: string, error: string): Promise<void> {
    await pool.query(
      `UPDATE documents SET entity_processing_status = 'failed',
       entity_processing_started_at = NULL, entity_processing_error = $2 WHERE id = $1`,
      [id, error.slice(0, 1000)],
    );
  }

  async generateMatchCandidates(limit = 500): Promise<{ candidatesCreated: number; candidatesRefreshed: number }> {
    const result = await pool.query(
      `WITH normalized AS (
         SELECT id, normalized_name,
           regexp_replace(
             normalized_name,
             '\\s+(llc|l l c|inc|incorporated|ltd|limited|gmbh|plc|corp|corporation|тов|пп|ат|прат|фоп)$',
             ''
           ) AS core_name
         FROM entities
         WHERE entity_type = 'organization'
       ),
       pairs AS (
         SELECT left_entity.id AS left_id, right_entity.id AS right_id,
           left_entity.core_name,
           left_entity.normalized_name AS left_name,
           right_entity.normalized_name AS right_name
         FROM normalized left_entity
         JOIN normalized right_entity
           ON left_entity.id < right_entity.id
          AND left_entity.core_name = right_entity.core_name
          AND left_entity.normalized_name <> right_entity.normalized_name
         WHERE length(left_entity.core_name) >= 2
           AND (left_entity.normalized_name ~ '\\s+(llc|l l c|inc|incorporated|ltd|limited|gmbh|plc|corp|corporation|тов|пп|ат|прат|фоп)$'
             OR right_entity.normalized_name ~ '\\s+(llc|l l c|inc|incorporated|ltd|limited|gmbh|plc|corp|corporation|тов|пп|ат|прат|фоп)$')
         ORDER BY left_entity.core_name, left_entity.id, right_entity.id
         LIMIT $1
       ),
       candidates AS (
         SELECT pairs.*,
           left_mentions.evidence AS left_evidence,
           right_mentions.evidence AS right_evidence
         FROM pairs
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.left_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) left_mentions ON left_mentions.evidence IS NOT NULL
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.right_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) right_mentions ON right_mentions.evidence IS NOT NULL
       )
       INSERT INTO entity_match_candidates (
         left_entity_id, right_entity_id, match_rule, normalized_core_name,
         left_evidence, right_evidence
       )
       SELECT left_id, right_id, 'same_name_without_legal_suffix', core_name,
         left_evidence, right_evidence
       FROM candidates
       ON CONFLICT (left_entity_id, right_entity_id) DO UPDATE
       SET left_evidence = EXCLUDED.left_evidence,
           right_evidence = EXCLUDED.right_evidence,
           updated_at = now()
       WHERE entity_match_candidates.review_status = 'pending'
       RETURNING (xmax = 0) AS inserted`,
      [Math.max(1, Math.min(5000, Math.floor(limit)))],
    );
    let candidatesCreated = 0;
    let candidatesRefreshed = 0;
    for (const row of result.rows as Array<{ inserted: boolean }>) {
      if (row.inserted) candidatesCreated += 1;
      else candidatesRefreshed += 1;
    }
    return { candidatesCreated, candidatesRefreshed };
  }

  async listMatchCandidates(limit = 50): Promise<EntityMatchCandidate[]> {
    const result = await pool.query(
      `SELECT candidate.id,
        candidate.left_entity_id,
        left_entity.canonical_name AS left_entity_name,
        candidate.right_entity_id,
        right_entity.canonical_name AS right_entity_name,
        candidate.normalized_core_name,
        candidate.match_rule,
        candidate.left_evidence,
        candidate.right_evidence,
        candidate.review_status,
        candidate.created_at
       FROM entity_match_candidates candidate
       JOIN entities left_entity ON left_entity.id = candidate.left_entity_id
       JOIN entities right_entity ON right_entity.id = candidate.right_entity_id
       WHERE candidate.review_status = 'pending'
       ORDER BY candidate.created_at DESC, candidate.id
       LIMIT $1`,
      [Math.max(1, Math.min(200, Math.floor(limit)))],
    );
    return result.rows as EntityMatchCandidate[];
  }
}

           AND right_entity.normalized_name ~ '\\s+(llc|l l c|inc|incorporated|ltd|limited|gmbh|plc|corp|corporation|тов|пп|ат|прат|фоп)$'
         ORDER BY left_entity.core_name, left_entity.id, right_entity.id
         LIMIT $1
       ),
       candidates AS (
         SELECT pairs.*,
           left_mentions.evidence AS left_evidence,
           right_mentions.evidence AS right_evidence
         FROM pairs
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.left_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) left_mentions ON left_mentions.evidence IS NOT NULL
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.right_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) right_mentions ON right_mentions.evidence IS NOT NULL
       )
       INSERT INTO entity_match_candidates (
         left_entity_id, right_entity_id, match_rule, normalized_core_name,
         left_evidence, right_evidence
       )
       SELECT left_id, right_id, 'same_name_without_legal_suffix', core_name,
         left_evidence, right_evidence
       FROM candidates
       ON CONFLICT (left_entity_id, right_entity_id) DO UPDATE
       SET left_evidence = EXCLUDED.left_evidence,
           right_evidence = EXCLUDED.right_evidence,
           updated_at = now()
       WHERE entity_match_candidates.review_status = 'pending'
       RETURNING (xmax = 0) AS inserted`,
      [Math.max(1, Math.min(5000, Math.floor(limit)))],
    );
    let candidatesCreated = 0;
    let candidatesRefreshed = 0;
    for (const row of result.rows as Array<{ inserted: boolean }>) {
      if (row.inserted) candidatesCreated += 1;
      else candidatesRefreshed += 1;
    }
    return { candidatesCreated, candidatesRefreshed };
  }

  async listMatchCandidates(limit = 50): Promise<EntityMatchCandidate[]> {
    const result = await pool.query(
      `SELECT candidate.id,
        candidate.left_entity_id,
        left_entity.canonical_name AS left_entity_name,
        candidate.right_entity_id,
        right_entity.canonical_name AS right_entity_name,
        candidate.normalized_core_name,
        candidate.match_rule,
        candidate.left_evidence,
        candidate.right_evidence,
        candidate.review_status,
        candidate.created_at
       FROM entity_match_candidates candidate
       JOIN entities left_entity ON left_entity.id = candidate.left_entity_id
       JOIN entities right_entity ON right_entity.id = candidate.right_entity_id
       WHERE candidate.review_status = 'pending'
       ORDER BY candidate.created_at DESC, candidate.id
       LIMIT $1`,
      [Math.max(1, Math.min(200, Math.floor(limit)))],
    );
    return result.rows as EntityMatchCandidate[];
  }
}
)
         ORDER BY left_entity.core_name, left_entity.id, right_entity.id
         LIMIT $1
       ),
       candidates AS (
         SELECT pairs.*,
           left_mentions.evidence AS left_evidence,
           right_mentions.evidence AS right_evidence
         FROM pairs
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.left_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) left_mentions ON left_mentions.evidence IS NOT NULL
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.right_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) right_mentions ON right_mentions.evidence IS NOT NULL
       )
       INSERT INTO entity_match_candidates (
         left_entity_id, right_entity_id, match_rule, normalized_core_name,
         left_evidence, right_evidence
       )
       SELECT left_id, right_id, 'same_name_without_legal_suffix', core_name,
         left_evidence, right_evidence
       FROM candidates
       ON CONFLICT (left_entity_id, right_entity_id) DO UPDATE
       SET left_evidence = EXCLUDED.left_evidence,
           right_evidence = EXCLUDED.right_evidence,
           updated_at = now()
       WHERE entity_match_candidates.review_status = 'pending'
       RETURNING (xmax = 0) AS inserted`,
      [Math.max(1, Math.min(5000, Math.floor(limit)))],
    );
    let candidatesCreated = 0;
    let candidatesRefreshed = 0;
    for (const row of result.rows as Array<{ inserted: boolean }>) {
      if (row.inserted) candidatesCreated += 1;
      else candidatesRefreshed += 1;
    }
    return { candidatesCreated, candidatesRefreshed };
  }

  async listMatchCandidates(limit = 50): Promise<EntityMatchCandidate[]> {
    const result = await pool.query(
      `SELECT candidate.id,
        candidate.left_entity_id,
        left_entity.canonical_name AS left_entity_name,
        candidate.right_entity_id,
        right_entity.canonical_name AS right_entity_name,
        candidate.normalized_core_name,
        candidate.match_rule,
        candidate.left_evidence,
        candidate.right_evidence,
        candidate.review_status,
        candidate.created_at
       FROM entity_match_candidates candidate
       JOIN entities left_entity ON left_entity.id = candidate.left_entity_id
       JOIN entities right_entity ON right_entity.id = candidate.right_entity_id
       WHERE candidate.review_status = 'pending'
       ORDER BY candidate.created_at DESC, candidate.id
       LIMIT $1`,
      [Math.max(1, Math.min(200, Math.floor(limit)))],
    );
    return result.rows as EntityMatchCandidate[];
  }
}

           AND right_entity.normalized_name ~ '\\s+(llc|l l c|inc|incorporated|ltd|limited|gmbh|plc|corp|corporation|тов|пп|ат|прат|фоп)$'
         ORDER BY left_entity.core_name, left_entity.id, right_entity.id
         LIMIT $1
       ),
       candidates AS (
         SELECT pairs.*,
           left_mentions.evidence AS left_evidence,
           right_mentions.evidence AS right_evidence
         FROM pairs
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.left_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) left_mentions ON left_mentions.evidence IS NOT NULL
         JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object(
             'mentionId', mention.id,
             'documentId', mention.document_id,
             'excerpt', mention.evidence_excerpt,
             'createdAt', mention.created_at
           ) ORDER BY mention.created_at DESC) AS evidence
           FROM (
             SELECT id, document_id, evidence_excerpt, created_at
             FROM entity_mentions
             WHERE entity_id = pairs.right_id
             ORDER BY created_at DESC
             LIMIT 5
           ) mention
         ) right_mentions ON right_mentions.evidence IS NOT NULL
       )
       INSERT INTO entity_match_candidates (
         left_entity_id, right_entity_id, match_rule, normalized_core_name,
         left_evidence, right_evidence
       )
       SELECT left_id, right_id, 'same_name_without_legal_suffix', core_name,
         left_evidence, right_evidence
       FROM candidates
       ON CONFLICT (left_entity_id, right_entity_id) DO UPDATE
       SET left_evidence = EXCLUDED.left_evidence,
           right_evidence = EXCLUDED.right_evidence,
           updated_at = now()
       WHERE entity_match_candidates.review_status = 'pending'
       RETURNING (xmax = 0) AS inserted`,
      [Math.max(1, Math.min(5000, Math.floor(limit)))],
    );
    let candidatesCreated = 0;
    let candidatesRefreshed = 0;
    for (const row of result.rows as Array<{ inserted: boolean }>) {
      if (row.inserted) candidatesCreated += 1;
      else candidatesRefreshed += 1;
    }
    return { candidatesCreated, candidatesRefreshed };
  }

  async listMatchCandidates(limit = 50): Promise<EntityMatchCandidate[]> {
    const result = await pool.query(
      `SELECT candidate.id,
        candidate.left_entity_id,
        left_entity.canonical_name AS left_entity_name,
        candidate.right_entity_id,
        right_entity.canonical_name AS right_entity_name,
        candidate.normalized_core_name,
        candidate.match_rule,
        candidate.left_evidence,
        candidate.right_evidence,
        candidate.review_status,
        candidate.created_at
       FROM entity_match_candidates candidate
       JOIN entities left_entity ON left_entity.id = candidate.left_entity_id
       JOIN entities right_entity ON right_entity.id = candidate.right_entity_id
       WHERE candidate.review_status = 'pending'
       ORDER BY candidate.created_at DESC, candidate.id
       LIMIT $1`,
      [Math.max(1, Math.min(200, Math.floor(limit)))],
    );
    return result.rows as EntityMatchCandidate[];
  }
}
