import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../pool.js', () => ({ pool: db }));

import { ContextPackageRepository } from './context-package-repository.js';

describe('ContextPackageRepository research snapshots', () => {
  beforeEach(() => db.query.mockReset());

  it('builds a bounded, provenance-aware immutable package from eligible context', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{
        id: 'context-1',
        context_key: 'market-signal',
        item_type: 'market_signal',
        title: 'Market context',
        content: { note: 'Active item' },
        provenance: { sourceId: 'source-1' },
        priority: 90,
        confidence: 0.8,
        tags: ['market'],
        valid_from: null,
        valid_until: null,
        updated_at: '2026-12-01T00:00:00.000Z',
      }] })
      .mockResolvedValueOnce({ rows: [{
        id: 'package-1',
        agent: 'opportunity-research-loop',
        task: 'Research opportunity op-1',
        selection: {},
        items: [],
        item_count: 4,
      }] });

    const result = await new ContextPackageRepository().buildResearchSnapshot({
      opportunityId: 'op-1',
      opportunity: { id: 'op-1', title: 'Test', problem: 'Problem', evidence: { large: 'not copied' } },
      research: { questions: [{ question: 'Q1' }], findings: [], evidence: [], unknowns: ['U1'] },
      evidenceRecords: [{
        id: 'evidence-1',
        sourceType: 'external_document',
        summary: 'External source',
        contentExcerpt: 'Source excerpt',
        sourceUrl: 'https://example.test/source',
      }],
      acceptedLearningInsights: [{
        id: 'insight-1', kind: 'pattern', statement: 'Accepted insight', status: 'accepted',
      }],
      iteration: 2,
    });

    expect(result.id).toBe('package-1');
    expect(db.query).toHaveBeenCalledTimes(2);
    const contextQuery = db.query.mock.calls[0];
    const insertQuery = db.query.mock.calls[1];
    expect(contextQuery?.[0]).toContain("WHERE status = 'active'");
    expect(contextQuery?.[0]).toContain('valid_until IS NULL OR valid_until > now()');
    expect(contextQuery?.[0]).toContain('LIMIT 25');
    const insertedItems = JSON.parse(String(insertQuery?.[1]?.[3]));
    const selection = JSON.parse(String(insertQuery?.[1]?.[2]));
    expect(insertedItems.map((item: { kind: string }) => item.kind)).toEqual([
      'opportunity', 'current_research', 'evidence', 'accepted_learning_insight', 'context_item',
    ]);
    expect(insertedItems[2]).toMatchObject({
      id: 'evidence-1',
      sourceType: 'external_document',
      sourceUrl: 'https://example.test/source',
      contentExcerpt: 'Source excerpt',
    });
    expect(insertedItems[3]).toMatchObject({ id: 'insight-1', kind: 'accepted_learning_insight' });
    expect(selection.included).toMatchObject({
      evidenceRecordIds: ['evidence-1'],
      learningInsightIds: ['insight-1'],
      contextItemIds: ['context-1'],
    });
    expect(insertedItems[0].content).not.toHaveProperty('evidence');
  });
});
