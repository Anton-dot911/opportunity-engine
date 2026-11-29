import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerExternalResearchRoutes } from './external-research-routes.js';

describe('external research routes', () => {
  it('validates and stores an operator-supplied URL batch', async () => {
    const app = Fastify();
    registerExternalResearchRoutes(app, {
      addSources: async (id: string, urls: string[]) => ({ opportunityId: id, requested: urls.length, results: [] }),
      listSources: async () => [],
    } as never);
    const response = await app.inject({
      method: 'POST',
      url: '/api/opportunities/00000000-0000-4000-8000-000000000001/research/sources',
      payload: { urls: ['https://example.com/article'] },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json().requested).toBe(1);
    await app.close();
  });

  it('rejects more than five URLs', async () => {
    const app = Fastify();
    registerExternalResearchRoutes(app, { addSources: async () => ({}), listSources: async () => [] } as never);
    const response = await app.inject({
      method: 'POST',
      url: '/api/opportunities/00000000-0000-4000-8000-000000000001/research/sources',
      payload: { urls: Array.from({ length: 6 }, (_, index) => `https://example.com/${index}`) },
    });
    expect(response.statusCode).toBe(400);
    await app.close();
  });

  it('returns stored source provenance', async () => {
    const app = Fastify();
    registerExternalResearchRoutes(app, {
      addSources: async () => ({}),
      listSources: async () => [{ id: 'source-1', canonical_url: 'https://example.com/article' }],
    } as never);
    const response = await app.inject({
      method: 'GET',
      url: '/api/opportunities/00000000-0000-4000-8000-000000000001/research/sources',
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()[0].id).toBe('source-1');
    await app.close();
  });
});
