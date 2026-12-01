import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../pool.js', () => ({ pool: db }));

import { OpportunityResearchLoopRepository } from './opportunity-research-loop-repository.js';

describe('OpportunityResearchLoopRepository external evidence context', () => {
  beforeEach(() => db.query.mockReset());

  it('loads processed provenance-linked external documents alongside opportunity signals', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ id: 'op-1', evidence: { signals: [{ signal_id: 'signal-1', summary: 'Signal summary' }] } }] })
      .mockResolvedValueOnce({ rows: [{ id: 'research-1', questions: [], findings: [], evidence: [], unknowns: [] }] })
      .mockResolvedValueOnce({ rows: [{ id: 'learning-1', status: 'accepted' }] })
      .mockResolvedValueOnce({ rows: [{
        source_id: 'source-1',
        document_id: 'document-1',
        source_url: 'https://example.com/source',
        canonical_url: 'https://example.com/canonical',
        title: 'External source',
        content_hash: 'sha256:abc',
        fetched_at: '2026-11-30T10:00:00.000Z',
        metadata: { provenance: { contentType: 'text/html' } },
        content_excerpt: 'Source-reported market observation',
      }] });

    const result = await new OpportunityResearchLoopRepository().loadInput('op-1');

    expect(result?.evidenceRecords).toEqual([
      expect.objectContaining({ id: 'signal-1', summary: 'Signal summary' }),
      expect.objectContaining({
        id: 'source-1',
        sourceType: 'external_document',
        documentId: 'document-1',
        sourceUrl: 'https://example.com/source',
        canonicalUrl: 'https://example.com/canonical',
        contentHash: 'sha256:abc',
        contentExcerpt: 'Source-reported market observation',
      }),
    ]);
    expect(result?.externalSourceCount).toBe(1);
    const externalSourceQuery = db.query.mock.calls[3];
    expect(externalSourceQuery?.[0]).toContain("d.processing_status = 'processed'");
    expect(externalSourceQuery?.[0]).toContain('LEFT(COALESCE(d.content, \'\'), 6000)');
    expect(externalSourceQuery?.[0]).toContain('LIMIT 10');
  });

  it('returns no evidence context when the opportunity does not exist', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    await expect(new OpportunityResearchLoopRepository().loadInput('missing')).resolves.toBeNull();
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  it('persists the immutable context package reference and exact input snapshot on a running execution', async () => {
    db.query.mockResolvedValueOnce({ rows: [{ id: 'run-1', context_package_id: 'package-1' }] });
    const inputSnapshot = { contextPackageId: 'package-1', iteration: 1 };
    const result = await new OpportunityResearchLoopRepository().attachContextPackage({
      runId: 'ai-run-1',
      contextPackageId: 'package-1',
      inputSnapshot,
    });
    expect(result).toEqual({ id: 'run-1', context_package_id: 'package-1' });
    const updateQuery = db.query.mock.calls[0];
    expect(updateQuery?.[0]).toContain('context_package_id = $2');
    expect(updateQuery?.[1]).toEqual(['ai-run-1', 'package-1', JSON.stringify(inputSnapshot)]);
  });
});
