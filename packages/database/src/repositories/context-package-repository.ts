import { pool } from '../pool.js';

export type ContextPackageInput = {
  agent: string;
  task: string;
  tags?: string[] | undefined;
  itemTypes?: string[] | undefined;
  limit?: number | undefined;
};

export type ResearchContextPackageInput = {
  opportunityId: string;
  opportunity: Record<string, unknown>;
  research: Record<string, unknown>;
  evidenceRecords: Array<Record<string, unknown>>;
  acceptedLearningInsights: Array<Record<string, unknown>>;
  iteration: number;
};

export class ContextPackageRepository {
  async build(input: ContextPackageInput) {
    const limit = Math.max(1, Math.min(100, Math.floor(input.limit ?? 20)));
    const tags = input.tags?.length ? input.tags : null;
    const itemTypes = input.itemTypes?.length ? input.itemTypes : null;
    const selection = { tags: tags ?? [], itemTypes: itemTypes ?? [], limit };
    const result = await pool.query(
      `WITH selected AS (
         SELECT id, context_key, item_type, title, content, provenance, priority, confidence,
                status, tags, valid_from, valid_until, created_at, updated_at,
                (priority * 0.65 + confidence * 25
                  + CASE WHEN cardinality($1::text[]) > 0
                         THEN (SELECT count(*) FROM unnest(tags) tag WHERE tag = ANY($1::text[])) * 8
                         ELSE 0 END) AS relevance_score
         FROM context_items
         WHERE status = 'active'
           AND (valid_from IS NULL OR valid_from <= now())
           AND (valid_until IS NULL OR valid_until > now())
           AND ($2::text[] IS NULL OR item_type = ANY($2::text[]))
         ORDER BY relevance_score DESC, updated_at DESC, id ASC
         LIMIT $3
       ), snapshot AS (
         SELECT COALESCE(jsonb_agg(to_jsonb(selected) - 'relevance_score'
                    ORDER BY relevance_score DESC, updated_at DESC, id ASC), '[]'::jsonb) AS items,
                count(*)::integer AS item_count
         FROM selected
       )
       INSERT INTO context_packages (agent, task, selection, items, item_count)
       SELECT $4, $5, $6::jsonb, snapshot.items, snapshot.item_count FROM snapshot
       RETURNING *`,
      [tags, itemTypes, limit, input.agent, input.task, JSON.stringify(selection)],
    );
    return result.rows[0];
  }

  async buildResearchSnapshot(input: ResearchContextPackageInput) {
    const contextResult = await pool.query(
      `SELECT id, context_key, item_type, title, content, provenance, priority, confidence,
              tags, valid_from, valid_until, updated_at
       FROM context_items
       WHERE status = 'active'
         AND (valid_from IS NULL OR valid_from <= now())
         AND (valid_until IS NULL OR valid_until > now())
       ORDER BY priority DESC, confidence DESC, updated_at DESC, id ASC
       LIMIT 25`,
    );

    const maxSerializedChars = 60_000;
    const items: Array<Record<string, unknown>> = [];
    let serializedChars = 2;
    const addBounded = (item: Record<string, unknown>) => {
      const size = JSON.stringify(item).length + 1;
      if (serializedChars + size > maxSerializedChars) return false;
      items.push(item);
      serializedChars += size;
      return true;
    };
    const compactValue = (value: unknown, maxChars = 1200) =>
      typeof value === 'string' ? value.slice(0, maxChars) : (JSON.stringify(value) ?? String(value)).slice(0, maxChars);

    const opportunity = Object.fromEntries(
      ['id', 'title', 'problem', 'target_segment', 'value_capture_mechanism', 'proposed_solution',
       'assumptions', 'unknowns', 'economics', 'risks']
        .filter((key) => input.opportunity[key] !== undefined)
        .map((key) => [key, compactValue(input.opportunity[key])]),
    );
    addBounded({ kind: 'opportunity', id: input.opportunityId, content: opportunity });

    const researchState = {
      questions: Array.isArray(input.research.questions) ? input.research.questions.slice(0, 10) : [],
      findings: Array.isArray(input.research.findings) ? input.research.findings.slice(0, 10) : [],
      evidence: Array.isArray(input.research.evidence) ? input.research.evidence.slice(0, 20) : [],
      unknowns: Array.isArray(input.research.unknowns) ? input.research.unknowns.slice(0, 15) : [],
    };
    addBounded({
      kind: 'current_research',
      content: JSON.stringify(researchState).slice(0, 8000),
    });

    const evidenceItems = [...input.evidenceRecords]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .slice(0, 30)
      .map((item) => ({
        kind: 'evidence',
        id: String(item.id ?? ''),
        sourceType: item.sourceType ?? 'unknown',
        summary: String(item.summary ?? '').slice(0, 400),
        documentId: item.documentId ?? null,
        sourceUrl: item.sourceUrl ?? null,
        canonicalUrl: item.canonicalUrl ?? null,
        contentHash: item.contentHash ?? null,
        fetchedAt: item.fetchedAt ?? null,
        contentExcerpt: typeof item.contentExcerpt === 'string' ? item.contentExcerpt.slice(0, 1200) : null,
        contribution: item.contribution ?? null,
      }));
    const includedEvidenceIds: string[] = [];
    for (const item of evidenceItems) {
      if (addBounded(item)) includedEvidenceIds.push(item.id);
    }

    const learningItems = [...input.acceptedLearningInsights]
      .slice(0, 20)
      .map((item) => ({
        kind: 'accepted_learning_insight',
        id: String(item.id ?? ''),
        insightKind: String(item.kind ?? '').slice(0, 80),
        statement: String(item.statement ?? '').slice(0, 500),
        supportCount: item.support_count ?? null,
        opportunityCount: item.opportunity_count ?? null,
        outcomeCounts: item.outcome_counts ?? null,
        experimentResultIds: item.experiment_result_ids ?? [],
      }));
    const includedLearningInsightIds: string[] = [];
    for (const item of learningItems) {
      if (addBounded(item)) includedLearningInsightIds.push(item.id);
    }

    const contextItems = contextResult.rows.map((item) => ({
      kind: 'context_item',
      id: String(item.id),
      contextKey: item.context_key,
      itemType: item.item_type,
      title: String(item.title).slice(0, 240),
      content: JSON.stringify(item.content).slice(0, 1000),
      provenance: JSON.stringify(item.provenance).slice(0, 500),
      priority: item.priority,
      confidence: item.confidence,
      tags: item.tags,
      validFrom: item.valid_from,
      validUntil: item.valid_until,
      updatedAt: item.updated_at,
    }));
    const includedContextItemIds: string[] = [];
    for (const item of contextItems) {
      if (addBounded(item)) includedContextItemIds.push(String(item.id));
    }

    const selection = {
      strategy: 'opportunity_research_v1',
      opportunityId: input.opportunityId,
      iteration: input.iteration,
      maxSerializedChars,
      actualSerializedChars: serializedChars,
      limits: { evidenceRecords: 30, acceptedLearningInsights: 20, activeContextItems: 25, excerptChars: 1200 },
      ordering: 'evidence_id_order_learning_relevance_order_context_priority',
      eligibility: {
        contextStatus: 'active',
        validAtBuildTime: true,
        learningInsightStatus: 'accepted',
        learningInsightBasis: 'completed_experiment_results',
      },
      included: {
        evidenceRecordIds: includedEvidenceIds,
        learningInsightIds: includedLearningInsightIds,
        contextItemIds: includedContextItemIds,
      },
    };
    const result = await pool.query(
      `INSERT INTO context_packages (agent, task, selection, items, item_count)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5)
       RETURNING *`,
      [
        'opportunity-research-loop',
        `Research opportunity ${input.opportunityId}`,
        JSON.stringify(selection),
        JSON.stringify(items),
        items.length,
      ],
    );
    return result.rows[0];
  }

  async getById(id: string) {
    const result = await pool.query('SELECT * FROM context_packages WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }
}
