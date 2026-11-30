import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { OpportunityExperimentRepository } from './opportunity-experiment-repository.js';

const databaseUrl = process.env.DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;
const db = databaseUrl ? new Pool({ connectionString: databaseUrl }) : null;
const repository = new OpportunityExperimentRepository();

type Fixture = { hypothesisId: string; opportunityId: string; experimentId?: string };
const fixtures: Fixture[] = [];

async function createFixture(): Promise<Fixture> {
  if (!db) throw new Error('DATABASE_URL is required for database integration tests');
  const hypothesis = await db.query(
    `INSERT INTO hypotheses
      (hypothesis_key, category, title, statement, mechanism, assumptions,
       falsification_criteria, confidence, generation_method)
     VALUES ($1, 'test', 'Experiment integration test', 'A testable business hypothesis.',
       'A test value capture mechanism', '[]'::jsonb, 'The test condition fails', 0.5, 'integration_test')
     RETURNING id`,
    [randomUUID()],
  );
  const opportunity = await db.query(
    `INSERT INTO opportunities
      (hypothesis_id, title, problem, target_segment, value_capture_mechanism,
       proposed_solution, evidence, assumptions, unknowns, economics, risks,
       validation_step, status)
     VALUES ($1, 'Integration opportunity', 'Test problem', 'Test segment',
       'Test value capture', 'Test solution', '{}'::jsonb, '[]'::jsonb,
       '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, 'Run an integration test', 'draft')
     RETURNING id`,
    [hypothesis.rows[0].id],
  );
  const fixture = { hypothesisId: hypothesis.rows[0].id as string, opportunityId: opportunity.rows[0].id as string };
  fixtures.push(fixture);
  return fixture;
}

async function createInProgressExperiment(fixture: Fixture): Promise<string> {
  const experiment = await repository.create({
    opportunityId: fixture.opportunityId,
    title: 'Buyer demand test',
    hypothesis: 'At least three buyers will request a paid pilot.',
    method: 'Present a defined offer to a small set of qualified buyers.',
    successCriteria: 'At least three qualified buyers request a paid pilot.',
    timeboxDays: 14,
  });
  expect(experiment).toBeTruthy();
  const id = experiment.id as string;
  fixture.experimentId = id;
  expect(await repository.approve(id, 'integration-operator')).toMatchObject({
    id, status: 'approved', approved_by: 'integration-operator',
  });
  expect(await repository.start(id)).toMatchObject({ id, status: 'in_progress' });
  return id;
}

describeDatabase('OpportunityExperimentRepository PostgreSQL integration', () => {
  beforeAll(async () => {
    await db!.query('SELECT 1');
    const migration = await db!.query(
      "SELECT 1 FROM schema_migrations WHERE name = '019_opportunity_experiments.sql'",
    );
    expect(migration.rowCount).toBe(1);
  });

  afterEach(async () => {
    if (!db) return;
    for (const fixture of fixtures.splice(0)) {
      if (fixture.experimentId) {
        await db.query('DELETE FROM opportunity_experiment_results WHERE experiment_id = $1', [fixture.experimentId]);
        await db.query('DELETE FROM opportunity_experiments WHERE id = $1', [fixture.experimentId]);
      }
      await db.query('DELETE FROM opportunities WHERE id = $1', [fixture.opportunityId]);
      await db.query('DELETE FROM hypotheses WHERE id = $1', [fixture.hypothesisId]);
    }
  });

  afterAll(async () => { await db?.end(); });

  it('persists the complete operator-approved lifecycle and linked feedback', async () => {
    const fixture = await createFixture();
    const experimentId = await createInProgressExperiment(fixture);
    const completed = await repository.complete(experimentId, {
      outcome: 'confirmed',
      actualMetrics: [{ name: 'pilot_requests', value: 3, unit: 'requests' }],
      successFactors: ['Clear buyer pain'],
      findings: 'Three qualified buyers requested a paid pilot.',
      recordedBy: 'integration-operator',
    });

    expect(completed).toMatchObject({
      experiment: { id: experimentId, status: 'completed', approved_by: 'integration-operator' },
      result: { experiment_id: experimentId, outcome: 'confirmed' },
    });
    const resultRows = await db!.query(
      'SELECT outcome, actual_metrics, recorded_by FROM opportunity_experiment_results WHERE experiment_id = $1',
      [experimentId],
    );
    expect(resultRows.rows).toHaveLength(1);
    expect(resultRows.rows[0]).toMatchObject({
      outcome: 'confirmed',
      actual_metrics: [{ name: 'pilot_requests', value: 3, unit: 'requests' }],
      recorded_by: 'integration-operator',
    });

    const feedbackRows = await db!.query(
      'SELECT opportunity_id, experiment_id, outcome, findings FROM opportunity_feedback WHERE experiment_id = $1',
      [experimentId],
    );
    expect(feedbackRows.rows).toHaveLength(1);
    expect(feedbackRows.rows[0]).toMatchObject({
      opportunity_id: fixture.opportunityId,
      experiment_id: experimentId,
      outcome: 'achieved',
      findings: 'Three qualified buyers requested a paid pilot.',
    });
  });

  it('rolls back result and completion when linked feedback cannot be inserted', async () => {
    const fixture = await createFixture();
    const experimentId = await createInProgressExperiment(fixture);
    await db!.query(
      `INSERT INTO opportunity_feedback (opportunity_id, experiment_id, outcome)
       VALUES ($1, $2, 'unknown')`,
      [fixture.opportunityId, experimentId],
    );

    await expect(repository.complete(experimentId, {
      outcome: 'confirmed', findings: 'This completion must roll back.',
    })).rejects.toMatchObject({ code: '23505' });

    const experiment = await db!.query('SELECT status FROM opportunity_experiments WHERE id = $1', [experimentId]);
    const results = await db!.query('SELECT id FROM opportunity_experiment_results WHERE experiment_id = $1', [experimentId]);
    const feedback = await db!.query('SELECT id FROM opportunity_feedback WHERE experiment_id = $1', [experimentId]);
    expect(experiment.rows[0]?.status).toBe('in_progress');
    expect(results.rows).toHaveLength(0);
    expect(feedback.rows).toHaveLength(1);
  });
});
