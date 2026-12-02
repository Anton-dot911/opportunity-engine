import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerOpportunityLearningRoutes } from './opportunity-learning-routes.js';

describe('opportunity learning routes', () => {
  it('returns evidence provenance for a valid insight id', async () => {
    const app = Fastify();
    const evidence = [{
      experiment_result_id: 'result-1',
      outcome: 'confirmed',
      experiment_id: 'experiment-1',
      experiment_title: 'Buyer demand test',
      opportunity_id: 'opportunity-1',
      opportunity_title: 'Wholesale distribution gap',
      findings: 'Two buyers agreed to a paid pilot.',
    }];
    registerOpportunityLearningRoutes(app, {
      generate: async () => ({ created: [] }),
      list: async () => [],
      analyze: async () => ({ classified: [], contradictions: [], recommendations: [] }),
      listEvidence: async (id: string) => id === '00000000-0000-4000-8000-000000000001' ? evidence : [],
      listReviews: async () => [],
      review: async () => null,
    } as never);
    const response = await app.inject({
      method: 'GET',
      url: '/api/learning/insights/00000000-0000-4000-8000-000000000001/evidence',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(evidence);
    await app.close();
  });

  it('rejects an invalid insight id for evidence', async () => {
    const app = Fastify();
    registerOpportunityLearningRoutes(app, {
      generate: async () => ({ created: [] }),
      list: async () => [],
      analyze: async () => ({ classified: [], contradictions: [], recommendations: [] }),
      listEvidence: async () => [],
      listReviews: async () => [],
      review: async () => null,
    } as never);
    const response = await app.inject({ method: 'GET', url: '/api/learning/insights/not-a-uuid/evidence' });
    expect(response.statusCode).toBe(400);
    await app.close();
  });

  it('returns review history for a valid insight id', async () => {
    const app = Fastify();
    registerOpportunityLearningRoutes(app, {
      generate: async () => ({ created: [] }),
      list: async () => [],
      analyze: async () => ({ classified: [], contradictions: [], recommendations: [] }),
      listReviews: async (id: string) => [{ insight_id: id, new_status: 'accepted' }],
      review: async () => null,
    } as never);
    const response = await app.inject({
      method: 'GET',
      url: '/api/learning/insights/00000000-0000-4000-8000-000000000001/reviews',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveLength(1);
    await app.close();
  });

  it('rejects an invalid insight id for review history', async () => {
    const app = Fastify();
    registerOpportunityLearningRoutes(app, {
      generate: async () => ({ created: [] }),
      list: async () => [],
      analyze: async () => ({ classified: [], contradictions: [], recommendations: [] }),
      listReviews: async () => [],
      review: async () => null,
    } as never);
    const response = await app.inject({ method: 'GET', url: '/api/learning/insights/not-a-uuid/reviews' });
    expect(response.statusCode).toBe(400);
    await app.close();
  });
});

describe('opportunity learning analysis route', () => {
  it('returns deterministic evidence analysis', async () => {
    const app = Fastify();
    registerOpportunityLearningRoutes(app, {
      generate: async () => ({ created: [] }),
      list: async () => [],
      analyze: async () => ({
        classified: [{ insightId: 'i1', category: 'distribution' }],
        contradictions: [],
        recommendations: [],
      }),
      listEvidence: async () => [],
      listReviews: async () => [],
      review: async () => null,
    } as never);
    const response = await app.inject({ method: 'GET', url: '/api/learning/analysis' });
    expect(response.statusCode).toBe(200);
    expect(response.json().classified[0].category).toBe('distribution');
    await app.close();
  });
});
