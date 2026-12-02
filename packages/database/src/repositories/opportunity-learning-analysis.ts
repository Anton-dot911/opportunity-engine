export type LearningInsight = {
  id: string;
  kind: 'success_factor' | 'failure_factor';
  statement: string;
  support_count: number;
  opportunity_count: number;
  feedback_ids: string[];
  experiment_result_ids: string[];
  outcome_counts: Record<string, number>;
  status: 'pending' | 'accepted' | 'rejected';
};

const FACTOR_CATEGORIES: Record<string, string[]> = {
  distribution: ['distribution', 'delivery', 'logistics', 'warehouse', 'retail', 'outlet', 'route'],
  pricing: ['price', 'pricing', 'margin', 'discount', 'cost', 'profit'],
  product: ['product', 'quality', 'assortment', 'packaging', 'brand'],
  customer: ['customer', 'client', 'buyer', 'demand', 'feedback', 'retention'],
  operations: ['process', 'operation', 'capacity', 'staff', 'team', 'execution', 'inventory'],
  marketing: ['marketing', 'promotion', 'advertising', 'campaign', 'awareness'],
  finance: ['finance', 'funding', 'cash', 'payment', 'budget', 'revenue'],
  regulation: ['regulation', 'license', 'compliance', 'tax', 'law', 'permit'],
  technology: ['technology', 'software', 'platform', 'automation', 'system', 'api'],
};

export function classifyLearningFactor(statement: string): string {
  const normalized = statement.toLowerCase();
  for (const [category, terms] of Object.entries(FACTOR_CATEGORIES)) {
    if (terms.some((term) => normalized.includes(term))) return category;
  }
  return 'other';
}

export function calculateLearningEvidenceStrength(supportCount: number, opportunityCount: number) {
  const independentOpportunities = Math.max(0, opportunityCount);
  const support = Math.max(0, supportCount);
  const band = independentOpportunities >= 5 && support >= 5
    ? 'strong'
    : independentOpportunities >= 3 && support >= 3
      ? 'moderate'
      : 'limited';
  return {
    band,
    supportCount: support,
    independentOpportunityCount: independentOpportunities,
    basis: 'completed_experiment_result_recurrence',
  } as const;
}

export function calculateWilsonInterval(successes: number, trials: number) {
  if (trials <= 0) return null;
  const n = trials;
  const p = Math.min(1, Math.max(0, successes)) / n;
  const z = 1.96;
  const denominator = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p) / n) + (z * z / (4 * n * n)))) / denominator;
  return {
    lower: Number(Math.max(0, center - margin).toFixed(4)),
    upper: Number(Math.min(1, center + margin).toFixed(4)),
    confidenceLevel: 0.95 as const,
    method: 'wilson_score_interval' as const,
  };
}

function normalize(statement: string): string {
  return statement.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function analyzeLearningInsights(insights: LearningInsight[]) {
  const classified = insights.map((insight) => {
    const counts = insight.outcome_counts ?? {};
    const confirmed = counts.confirmed ?? 0;
    const notConfirmed = counts.not_confirmed ?? 0;
    const inconclusive = counts.inconclusive ?? 0;
    const sampleSize = (insight.experiment_result_ids ?? []).length;
    const evaluableSampleSize = confirmed + notConfirmed;
    const confirmedRate = evaluableSampleSize > 0
      ? Number((confirmed / evaluableSampleSize).toFixed(4))
      : null;
    const interval = calculateWilsonInterval(confirmed, evaluableSampleSize);
    const evidenceStrength = calculateLearningEvidenceStrength(
      insight.support_count,
      insight.opportunity_count,
    );
    const outcomeBasis = sampleSize > 0
      ? 'completed_operator_recorded_experiment_results'
      : 'no_eligible_experiment_result_provenance';
    const uncertaintyLabel = interval === null
      ? 'not_estimable'
      : evaluableSampleSize < 10 || interval.upper - interval.lower > 0.5
        ? 'high'
        : interval.upper - interval.lower > 0.25
          ? 'moderate'
          : 'lower';

    return {
      insightId: insight.id,
      kind: insight.kind,
      statement: insight.statement,
      category: classifyLearningFactor(insight.statement),
      status: insight.status,
      evaluation: {
        sampleSize,
        opportunityCount: insight.opportunity_count,
        evaluableSampleSize,
        inconclusiveCount: inconclusive,
        outcomeCounts: { confirmed, notConfirmed, inconclusive },
        confirmedRate,
        wilson95: interval,
        uncertaintyLabel,
        outcomeBasis,
      },
      evidenceStrength,
    };
  });

  const byFactor = new Map<string, { success?: LearningInsight; failure?: LearningInsight }>();
  for (const insight of insights) {
    const key = normalize(insight.statement);
    const entry = byFactor.get(key) ?? {};
    if (insight.kind === 'success_factor') entry.success = insight;
    else entry.failure = insight;
    byFactor.set(key, entry);
  }
  const contradictions = [...byFactor.entries()]
    .filter(([, pair]) => pair.success && pair.failure)
    .map(([normalizedFactor, pair]) => ({
      normalizedFactor,
      successInsightId: pair.success!.id,
      failureInsightId: pair.failure!.id,
      successOpportunityCount: pair.success!.opportunity_count,
      failureOpportunityCount: pair.failure!.opportunity_count,
      interpretation: 'same_normalized_factor_recorded_as_both_success_and_failure',
      requiresHumanReview: true,
    }));

  const recommendations = classified.map((item) => {
    const hasContradiction = contradictions.some((entry) =>
      entry.successInsightId === item.insightId || entry.failureInsightId === item.insightId);
    const mixedOutcomes = item.evaluation.confirmedRate !== null
      && item.evaluation.confirmedRate > 0
      && item.evaluation.confirmedRate < 1;
    const action = hasContradiction
      ? 'review_conflicting_feedback'
      : item.evaluation.sampleSize < 3
        ? 'collect_more_experiment_results'
        : mixedOutcomes
          ? 'inspect_outcome_variation'
          : 'retain_as_observed_pattern';
    return {
      insightId: item.insightId,
      action,
      rationale: hasContradiction
        ? 'The same normalized factor appears in both success and failure experiment feedback.'
        : item.evaluation.sampleSize < 3
          ? 'The completed-experiment sample is small; gather results from more distinct opportunities.'
          : mixedOutcomes
            ? 'Confirmed and not-confirmed outcomes are mixed; inspect context before drawing conclusions.'
            : 'The recorded experiment outcome pattern is consistent in the available sample.',
      advisoryOnly: true,
    };
  });

  return {
    generatedFrom: 'completed_opportunity_experiment_results',
    classified,
    contradictions,
    recommendations,
    limitations: [
      'Only feedback linked to completed experiment results is eligible for new Learning Insight generation.',
      'The sample contains operator-recorded experiments, not independently audited outcomes.',
      'The Wilson interval describes the observed confirmed-outcome rate among experiments reporting this factor; it does not measure causal impact.',
      'Inconclusive results are reported separately and excluded from the confirmed-rate denominator.',
      'Evidence strength is a recurrence heuristic, not statistical confidence.',
      'Recommendations are advisory and require operator review.',
    ],
  };
}
