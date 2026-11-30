import { beforeEach, describe, expect, it, vi } from 'vitest';

const client = { query: vi.fn(), release: vi.fn() };
const db = vi.hoisted(() => ({ connect: vi.fn() }));
vi.mock('../pool.js', () => ({ pool: db }));

import { OpportunityExperimentRepository } from './opportunity-experiment-repository.js';

describe('OpportunityExperimentRepository', () => {
  beforeEach(() => {
    client.query.mockReset();
    client.release.mockReset();
    db.connect.mockReset().mockResolvedValue(client);
  });

  it('atomically stores the result, appends feedback, and completes the experiment', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'experiment-1', opportunity_id: 'opportunity-1', validation_id: null }] })
      .mockResolvedValueOnce({ rows: [{ id: 'result-1', outcome: 'confirmed' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'feedback-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'experiment-1', status: 'completed' }] });

    const result = await new OpportunityExperimentRepository().complete('experiment-1', {
      outcome: 'confirmed',
      actualMetrics: [{ name: 'repeat_orders', value: 3, unit: 'orders', period: '30 days' }],
      successFactors: ['Existing distribution'],
    });

    expect(result).toMatchObject({
      experiment: { id: 'experiment-1', status: 'completed' },
      result: { id: 'result-1', outcome: 'confirmed' },
    });
    expect(client.query.mock.calls[0]?.[0]).toBe('BEGIN');
    expect(client.query.mock.calls[3]?.[0]).toContain('INSERT INTO opportunity_feedback');
    expect(client.query.mock.calls[3]?.[1]?.[3]).toBe('achieved');
    expect(client.query.mock.calls.at(-1)?.[0]).toBe('COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('does not write a result when the experiment is not in progress', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({ rows: [] }); // No in-progress experiment found
    const result = await new OpportunityExperimentRepository().complete('experiment-1', { outcome: 'inconclusive' });
    expect(result).toBeNull();
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', expect.stringContaining('FOR UPDATE'), 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledOnce();
  });
});
