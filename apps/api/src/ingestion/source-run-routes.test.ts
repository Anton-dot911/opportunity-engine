import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSourceRunRoutes } from './source-run-routes.js';

describe('source ingestion run history', () => {
  const apps: ReturnType<typeof Fastify>[] = [];

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it('returns recent runs for a registered source', async () => {
    const app = Fastify();
    apps.push(app);
    const listRuns = vi.fn().mockResolvedValue([
      { id: 'run-1', metadata: { trigger: 'scheduled' } },
    ]);
    registerSourceRunRoutes(
      app,
      { getById: vi.fn().mockResolvedValue({ id: 'source-1' }) } as never,
      { listRuns } as never,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/api/sources/7f2b4e9c-4a2f-4c4f-8e6a-2c0e3b9f1a11/runs?limit=5',
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toHaveLength(1);
    expect(listRuns).toHaveBeenCalledWith('source-1', 5);
  });

  it('rejects invalid source IDs', async () => {
    const app = Fastify();
    apps.push(app);
    const getById = vi.fn();
    registerSourceRunRoutes(
      app,
      { getById } as never,
      { listRuns: vi.fn() } as never,
    );

    const response = await app.inject({
      method: 'GET',
      url: '/api/sources/nope/runs',
    });

    expect(response.statusCode).toBe(400);
    expect(getById).not.toHaveBeenCalled();
  });
});
