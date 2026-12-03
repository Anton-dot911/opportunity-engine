import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { EntityMatchCandidateService } from './entity-match-candidate-service.js';

const querySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).optional() });
const bodySchema = z.object({ limit: z.number().int().min(1).max(5000).optional() });

type CandidateService = Pick<EntityMatchCandidateService, 'scan' | 'list'>;

export function registerEntityMatchCandidateRoutes(
  app: FastifyInstance,
  service: CandidateService = new EntityMatchCandidateService(),
): void {
  app.get('/api/entities/match-candidates', async (request, reply) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
    try {
      return await service.list(parsed.data.limit ?? 50);
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'ENTITY_MATCH_CANDIDATES_UNAVAILABLE' });
    }
  });

  app.post('/api/entities/match-candidates/scan', async (request, reply) => {
    const parsed = bodySchema.safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
    try {
      return await service.scan(parsed.data.limit ?? 500);
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'ENTITY_MATCH_SCAN_UNAVAILABLE' });
    }
  });
}
