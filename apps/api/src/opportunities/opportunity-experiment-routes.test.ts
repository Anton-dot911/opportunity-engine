import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import type { ExperimentInput, ExperimentResultInput } from '@oe/database';
import { registerOpportunityExperimentRoutes } from './opportunity-experiment-routes.js';

describe('opportunity experiment routes', () => {
  it('creates an experiment as a draft without starting it', async () => {
    const app = Fastify();
    let input: ExperimentInput | undefined;
    registerOpportunityExperimentRoutes(app, {
      create: async (value: ExperimentInput) => { input = value; return { id: 'experiment-id', status: 'draft', ...value }; },
      list: async () => [],
      approve: async () => null,
      start: async () => null,
      complete: async () => null,
    } as never);
    const response = await app.inject({
      method: 'POST',
      url: '/api/opportunities/00000000-0000-4000-8000-000000000001/experiments',
      payload: {
        title: 'Pilot with five retailers',
        hypothesis: 'Retailers will reorder this product every month',
        method: 'Offer a limited pilot to five retailers and record paid repeat orders',
        successCriteria: 'At least three retailers place a second paid order within 30 days',
        budgetEstimate: 500,
        currency: 'usd',
        timeboxDays: 30,
      },
    });
    expect(response.statusCode).toBe(201);
    expect(input).toMatchObject({ opportunityId: '00000000-0000-4000-8000-000000000001', currency: 'USD' });
    expect(response.json().status).toBe('draft');
    await app.close();
  });

  it('requires an explicit approval before an experiment can start', async () => {
    const app = Fastify();
    let approvedId: string | undefined;
    registerOpportunityExperimentRoutes(app, {
      create: async () => null,
      list: async () => [],
      approve: async (id: string) => { approvedId = id; return { id, status: 'approved' }; },
      start: async () => null,
      complete: async () => null,
    } as never);
    const response = await app.inject({
      method: 'POST',
      url: '/api/experiments/00000000-0000-4000-8000-000000000001/approve',
      payload: { approvedBy: 'operator' },
    });
    expect(response.statusCode).toBe(200);
    expect(approvedId).toBe('00000000-0000-4000-8000-000000000001');
    await app.close();
  });

  it('rejects results that do not match the metric contract', async () => {
    const app = Fastify();
    let completed = false;
    registerOpportunityExperimentRoutes(app, {
      create: async () => null,
      list: async () => [],
      approve: async () => null,
      start: async () => null,
      complete: async (_id: string, _input: ExperimentResultInput) => { completed = true; return {}; },
    } as never);
    const response = await app.inject({
      method: 'POST',
      url: '/api/experiments/00000000-0000-4000-8000-000000000001/results',
      payload: { outcome: 'confirmed', actualMetrics: [{ name: 'revenue', value: 100 }] },
    });
    expect(response.statusCode).toBe(400);
    expect(completed).toBe(false);
    await app.close();
  });
});
