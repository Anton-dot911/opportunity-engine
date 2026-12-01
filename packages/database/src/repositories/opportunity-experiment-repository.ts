import { pool } from '../pool.js';

export type ExperimentInput = {
  opportunityId: string;
  validationId?: string | null | undefined;
  title: string;
  hypothesis: string;
  method: string;
  successCriteria: string;
  budgetEstimate?: number | null | undefined;
  currency?: string | null | undefined;
  timeboxDays: number;
};

export type ExperimentResultInput = {
  outcome: 'confirmed' | 'not_confirmed' | 'inconclusive';
  actualMetrics?: unknown[] | undefined;
  successFactors?: string[] | undefined;
  failureFactors?: string[] | undefined;
  findings?: string | null | undefined;
  evidence?: unknown[] | undefined;
  recordedBy?: string | null | undefined;
  occurredAt?: string | null | undefined;
};

export class OpportunityExperimentRepository {
  async create(input: ExperimentInput) {
    const result = await pool.query(
      `INSERT INTO opportunity_experiments
       (opportunity_id, validation_id, title, hypothesis, method, success_criteria,
        budget_estimate, currency, timebox_days)
       SELECT o.id, v.id, $3, $4, $5, $6, $7, $8, $9
       FROM opportunities o
       LEFT JOIN opportunity_validations v
         ON v.id = $2::uuid AND v.opportunity_id = o.id
       WHERE o.id = $1 AND ($2::uuid IS NULL OR v.id IS NOT NULL)
       RETURNING *`,
      [input.opportunityId, input.validationId ?? null, input.title, input.hypothesis,
        input.method, input.successCriteria, input.budgetEstimate ?? null,
        input.currency ?? null, input.timeboxDays],
    );
    return result.rows[0] ?? null;
  }

  async list(opportunityId: string) {
    return (await pool.query(
      `SELECT e.*, r.outcome AS result_outcome, r.findings AS result_findings
       FROM opportunity_experiments e
       LEFT JOIN opportunity_experiment_results r ON r.experiment_id = e.id
       WHERE e.opportunity_id = $1
       ORDER BY e.created_at DESC, e.id DESC`,
      [opportunityId],
    )).rows;
  }

  async approve(id: string, approvedBy: string) {
    const result = await pool.query(
      `UPDATE opportunity_experiments
       SET status = 'approved', approved_by = $2, approved_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'draft'
       RETURNING *`,
      [id, approvedBy],
    );
    return result.rows[0] ?? null;
  }

  async start(id: string) {
    const result = await pool.query(
      `UPDATE opportunity_experiments
       SET status = 'in_progress', started_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'approved'
       RETURNING *`,
      [id],
    );
    return result.rows[0] ?? null;
  }

  async complete(id: string, input: ExperimentResultInput) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const experiment = await client.query(
        `SELECT * FROM opportunity_experiments
         WHERE id = $1 AND status = 'in_progress' FOR UPDATE`,
        [id],
      );
      if (!experiment.rows[0]) {
        await client.query('ROLLBACK');
        return null;
      }
      const result = await client.query(
        `INSERT INTO opportunity_experiment_results
         (experiment_id, outcome, actual_metrics, success_factors, failure_factors,
          findings, evidence, recorded_by, occurred_at)
         VALUES ($1,$2,$3::jsonb,$4::jsonb,$5::jsonb,$6,$7::jsonb,$8,$9)
         RETURNING *`,
        [id, input.outcome, JSON.stringify(input.actualMetrics ?? []),
          JSON.stringify(input.successFactors ?? []), JSON.stringify(input.failureFactors ?? []),
          input.findings ?? null, JSON.stringify(input.evidence ?? []),
          input.recordedBy ?? null, input.occurredAt ?? null],
      );
      const feedbackOutcome = input.outcome === 'confirmed'
        ? 'achieved'
        : input.outcome === 'not_confirmed' ? 'not_achieved' : 'unknown';
      await client.query(
        `INSERT INTO opportunity_feedback
         (opportunity_id, validation_id, experiment_id, outcome, actual_metrics,
          success_factors, failure_factors, findings, evidence, recorded_by, occurred_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9::jsonb,$10,$11)`,
        [experiment.rows[0].opportunity_id, experiment.rows[0].validation_id, id,
          feedbackOutcome, JSON.stringify(input.actualMetrics ?? []),
          JSON.stringify(input.successFactors ?? []), JSON.stringify(input.failureFactors ?? []),
          input.findings ?? null, JSON.stringify(input.evidence ?? []),
          input.recordedBy ?? null, input.occurredAt ?? null],
      );
      const updated = await client.query(
        `UPDATE opportunity_experiments
         SET status = 'completed', completed_at = now(), updated_at = now()
         WHERE id = $1 RETURNING *`,
        [id],
      );
      await client.query('COMMIT');
      return { experiment: updated.rows[0], result: result.rows[0] };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
