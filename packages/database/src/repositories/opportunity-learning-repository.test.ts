import { describe, expect, it } from 'vitest';
import { aggregateLearningFactors, normalizeLearningFactor } from './opportunity-learning-repository.js';

describe('normalizeLearningFactor', () => {
  it('normalizes case and whitespace', () => {
    expect(normalizeLearningFactor('  Strong\t distribution\nNETWORK  '))
      .toBe('strong distribution network');
  });
});

describe('aggregateLearningFactors', () => {
  it('groups factors only from completed experiment results across distinct opportunities', () => {
    const result = aggregateLearningFactors([
      { id: 'f1', opportunity_id: 'o1', experiment_result_id: 'r1', experiment_outcome: 'confirmed', success_factors: ['Strong  distribution'], failure_factors: [] },
      { id: 'f2', opportunity_id: 'o2', experiment_result_id: 'r2', experiment_outcome: 'not_confirmed', success_factors: [' strong distribution '], failure_factors: [] },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      key: 'success_factor:strong distribution',
      kind: 'success_factor',
      opportunityIds: new Set(['o1', 'o2']),
      feedbackIds: new Set(['f1', 'f2']),
      experimentResultIds: new Set(['r1', 'r2']),
      outcomes: { confirmed: 1, not_confirmed: 1 },
    });
  });

  it('excludes manual feedback without an experiment result', () => {
    const result = aggregateLearningFactors([
      { id: 'f1', opportunity_id: 'o1', experiment_result_id: null, experiment_outcome: null, success_factors: ['Repeat'], failure_factors: [] },
      { id: 'f2', opportunity_id: 'o2', experiment_result_id: 'r2', experiment_outcome: 'confirmed', success_factors: ['Repeat'], failure_factors: [] },
    ]);
    expect(result).toHaveLength(0);
  });

  it('requires two distinct opportunities and counts a factor once per feedback record', () => {
    const result = aggregateLearningFactors([
      { id: 'f1', opportunity_id: 'o1', experiment_result_id: 'r1', experiment_outcome: 'confirmed', success_factors: ['Repeat', ' repeat '], failure_factors: [] },
      { id: 'f2', opportunity_id: 'o1', experiment_result_id: 'r2', experiment_outcome: 'confirmed', success_factors: ['REPEAT'], failure_factors: [] },
    ]);
    expect(result).toHaveLength(0);
  });

  it('keeps success and failure factors separate', () => {
    const result = aggregateLearningFactors([
      { id: 'f1', opportunity_id: 'o1', experiment_result_id: 'r1', experiment_outcome: 'confirmed', success_factors: ['Fast delivery'], failure_factors: [] },
      { id: 'f2', opportunity_id: 'o2', experiment_result_id: 'r2', experiment_outcome: 'not_confirmed', success_factors: [], failure_factors: ['fast delivery'] },
    ]);
    expect(result).toHaveLength(0);
  });
});
