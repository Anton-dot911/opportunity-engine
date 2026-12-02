import { describe, expect, it } from 'vitest';
import {
  analyzeLearningInsights,
  calculateLearningEvidenceStrength,
  calculateWilsonInterval,
  classifyLearningFactor,
} from './opportunity-learning-analysis.js';

describe('classifyLearningFactor', () => {
  it('classifies known keyword groups and falls back to other', () => {
    expect(classifyLearningFactor('Improved warehouse delivery')).toBe('distribution');
    expect(classifyLearningFactor('Customer retention improved')).toBe('customer');
    expect(classifyLearningFactor('Unmapped observation')).toBe('other');
  });
});

describe('calculateLearningEvidenceStrength', () => {
  it('uses completed experiment recurrence, not statistical confidence', () => {
    expect(calculateLearningEvidenceStrength(5, 5)).toMatchObject({
      band: 'strong',
      supportCount: 5,
      independentOpportunityCount: 5,
      basis: 'completed_experiment_result_recurrence',
    });
    expect(calculateLearningEvidenceStrength(2, 2).band).toBe('limited');
  });
});

describe('calculateWilsonInterval', () => {
  it('returns a bounded 95% interval and handles empty samples', () => {
    expect(calculateWilsonInterval(5, 10)).toMatchObject({
      confidenceLevel: 0.95,
      method: 'wilson_score_interval',
    });
    expect(calculateWilsonInterval(0, 0)).toBeNull();
  });
});

describe('analyzeLearningInsights', () => {
  it('reports experiment sample size, outcome basis, uncertainty, and contradictions', () => {
    const result = analyzeLearningInsights([
      {
        id: 'success-1', kind: 'success_factor', statement: 'Strong distribution',
        support_count: 4, opportunity_count: 3, feedback_ids: ['f1','f2','f3','f4'],
        experiment_result_ids: ['r1','r2','r3','r4'],
        outcome_counts: { confirmed: 2, not_confirmed: 1, inconclusive: 1 }, status: 'pending',
      },
      {
        id: 'failure-1', kind: 'failure_factor', statement: ' strong  distribution ',
        support_count: 3, opportunity_count: 2, feedback_ids: ['f5','f6','f7'],
        experiment_result_ids: ['r5','r6','r7'],
        outcome_counts: { not_confirmed: 3 }, status: 'accepted',
      },
    ]);
    expect(result.classified[0]).toMatchObject({
      category: 'distribution',
      evaluation: {
        sampleSize: 4,
        opportunityCount: 3,
        evaluableSampleSize: 3,
        inconclusiveCount: 1,
        confirmedRate: 0.6667,
        outcomeBasis: 'completed_operator_recorded_experiment_results',
      },
      evidenceStrength: { band: 'moderate' },
    });
    expect(result.classified[0]?.evaluation.wilson95).not.toBeNull();
    expect(result.contradictions).toHaveLength(1);
    expect(result.contradictions[0]?.requiresHumanReview).toBe(true);
    expect(result.recommendations[0]).toMatchObject({
      insightId: 'success-1',
      action: 'review_conflicting_feedback',
      advisoryOnly: true,
    });
  });

  it('does not infer a rate for legacy insights without experiment result provenance', () => {
    const result = analyzeLearningInsights([{
      id: 'legacy', kind: 'success_factor', statement: 'Legacy factor',
      support_count: 2, opportunity_count: 2, feedback_ids: ['f1','f2'],
      experiment_result_ids: [], outcome_counts: { achieved: 2 }, status: 'pending',
    }]);
    expect(result.classified[0]?.evaluation).toMatchObject({
      sampleSize: 0,
      confirmedRate: null,
      wilson95: null,
      outcomeBasis: 'no_eligible_experiment_result_provenance',
      uncertaintyLabel: 'not_estimable',
    });
  });
});
