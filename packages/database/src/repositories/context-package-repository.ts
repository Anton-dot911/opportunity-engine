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

    const opportunity = Object.fromEntries(
      ['id', 'title', 'problem', 'target_segment', 'value_capture_mechanism', 'proposed_solution',
       'assumptions', 'unknowns', 'economics', 'risks']
        .filter((key) => input.opportunity[key] !== undefined)
        .map((key) => [key, input.opportunity[key]]),
    );
    const currentResearch = {
      questions: Array.isArray(input.research.questions) ? input.research.questions.slice(0, 20) : [],
      findings: Array.isArray(input.research.findings) ? input.research.findings.slice(0, 20) : [],
      evidence: Array.isArray(input.research.evidence) ? input.research.evidence.slice(0, 30) : [],
      unknowns: Array.isArray(input.research.unknowns) ? input.research.unknowns.slice(0, 30) : [],
    };
    const evidenceItems = [...input.evidenceRecords]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .slice(0, 30)
      .map((item) => ({
        kind: 'evidence',
        id: String(item.id ?? ''),
        sourceType: item.sourceType ?? 'unknown',
        summary: String(item.summary ?? '').slice(0, 1200),
        documentId: item.documentId ?? null,
        sourceUrl: item.sourceUrl ?? null,
        canonicalUrl: item.canonicalUrl ?? null,
        contentHash: item.contentHash ?? null,
        fetchedAt: item.fetchedAt ?? null,
        contentExcerpt: typeof item.contentExcerpt === 'string' ? item.contentExcerpt.slice(0, 4000) : null,
        contribution: item.contribution ?? null,
      }));
    const learningItems = [...input.acceptedLearningInsights]
      .sort((a, b) => String(a.id).localeCompare(String(b.id)))
      .slice(0, 20)
      .map((item) => ({
        kind: 'accepted_learning_insight',
        id: String(item.id ?? ''),
        insightKind: String(item.kind ?? '').slice(0, 80),
        statement: String(item.statement ?? '').slice(0, 1200),
        supportCount: item.support_count ?? null,
        opportunityCount: item.opportunity_count ?? null,
        outcomeCounts: item.outcome_counts ?? null,
      }));
    const contextItems = contextResult.rows.map((item) => ({
      kind: 'context_item',
      id: item.id,
      contextKey: item.context_key,
      itemType: item.item_type,
      title: item.title,
      content: JSON.stringify(item.content).slice(0, 4000),
      provenance: JSON.stringify(item.provenance).slice(0, 1500),
      priority: item.priority,
      confidence: item.confidence,
      tags: item.tags,
      validFrom: item.valid_from,
      validUntil: item.valid_until,
      updatedAt: item.updated_at,
    }));
    const items = [
      { kind: 'opportunity', id: input.opportunityId, content: opportunity },
      { kind: 'current_research', content: currentResearch },
      ...evidenceItems,
      ...learningItems,
      ...contextItems,
    ];
    const selection = {
      strategy: 'opportunity_research_v1',
      opportunityId: input.opportunityId,
      iteration: input.iteration,
      limits: { evidenceRecords: 30, acceptedLearningInsights: 20, activeContextItems: 25, excerptChars: 4000 },
      ordering: 'stable_id_order_with_active_context_priority',
      eligibility: { contextStatus: 'active', validAtBuildTime: true, learningInsightStatus: 'accepted' },
      included: {
        evidenceRecordIds: evidenceItems.map((item) => item.id),
        learningInsightIds: learningItems.map((item) => item.id),
        contextItemIds: contextItems.map((item) => item.id),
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
