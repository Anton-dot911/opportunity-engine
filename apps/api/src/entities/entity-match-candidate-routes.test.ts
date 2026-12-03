import { describe, expect, it } from 'vitest';
import Fastify from 'fastify';
import { registerEntityMatchCandidateRoutes } from './entity-match-candidate-routes.js';

describe('entity match candidate routes', () => {
  it('lists pending candidates with a bounded limit', async () => {
    const app = Fastify();
    const service = {
      list: async (limit: number) => [{ id: 'candidate-1', limit }],
      scan: async () => ({ candidatesCreated: 0, candidatesRefreshed: 0 }),
    };
    registerEntityMatchCandidateRoutes(app, service);
    const response = await app.inject({ method: 'GET', url: '/api/entities/match-candidates?limit=12' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([{ id: 'candidate-1', limit: 12 }]);
    await app.close();
  });

  it('rejects invalid list and scan limits', async () => {
    const app = Fastify();
    const service = {
      list: async () => [],
      scan: async () => ({ candidatesCreated: 0, candidatesRefreshed: 0 }),
    };
    registerEntityMatchCandidateRoutes(app, service);
    const listResponse = await app.inject({ method: 'GET', url: '/api/entities/match-candidates?limit=0' });
    const scanResponse = await app.inject({ method: 'POST', url: '/api/entities/match-candidates/scan', payload: { limit: 0 } });
    expect(listResponse.statusCode).toBe(400);
    expect(scanResponse.statusCode).toBe(400);
    await app.close();
  });

  it('runs a bounded scan with the default limit', async () => {
    const app = Fastify();
    let receivedLimit = 0;
    const service = {
      list: async () => [],
      scan: async (limit: number) => {
        receivedLimit = limit;
        return { candidatesCreated: 2, candidatesRefreshed: 1 };
      },
    };
    registerEntityMatchCandidateRoutes(app, service);
    const response = await app.inject({ method: 'POST', url: '/api/entities/match-candidates/scan', payload: {} });
    expect(response.statusCode).toBe(200);
    expect(receivedLimit).toBe(500);
    expect(response.json()).toEqual({ candidatesCreated: 2, candidatesRefreshed: 1 });
    await app.close();
  });
});
