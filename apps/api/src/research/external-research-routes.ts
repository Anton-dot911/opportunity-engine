import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ExternalResearchService } from './external-research-service.js';

const paramsSchema = z.object({ id: z.string().uuid() });
const bodySchema = z.object({
  urls: z.array(z.string().url().max(2048)).min(1).max(5),
});

export function registerExternalResearchRoutes(
  app: FastifyInstance,
  service = new ExternalResearchService(
    undefined,
    undefined,
    env.RESEARCH_ALLOWED_HOSTS.split(',').map((host) => host.trim()).filter(Boolean),
  ),
) {
  app.get('/api/opportunities/:id/research/sources', async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    try { return await service.listSources(params.data.id); }
    catch (error) { app.log.error(error); return reply.code(503).send({ error: 'EXTERNAL_RESEARCH_UNAVAILABLE' }); }
  });

  app.post('/api/opportunities/:id/research/sources', async (request, reply) => {
    const params = paramsSchema.safeParse(request.params);
    const body = bodySchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    }
    try {
      const result = await service.addSources(params.data.id, body.data.urls);
      return reply.code(201).send(result);
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : 'EXTERNAL_RESEARCH_UNAVAILABLE';
      if (code === 'OPPORTUNITY_NOT_FOUND') return reply.code(404).send({ error: code });
      if (code === 'RESEARCH_SOURCE_ALLOWLIST_NOT_CONFIGURED') return reply.code(503).send({ error: code });
      app.log.error(error);
      return reply.code(503).send({ error: 'EXTERNAL_RESEARCH_UNAVAILABLE' });
    }
  });
}
