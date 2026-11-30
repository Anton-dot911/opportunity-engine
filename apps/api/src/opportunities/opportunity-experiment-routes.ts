import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { OpportunityExperimentRepository } from '@oe/database';

const idSchema = z.string().uuid();
const createSchema = z.object({
  validationId: idSchema.optional().nullable(),
  title: z.string().trim().min(1).max(160),
  hypothesis: z.string().trim().min(10).max(2000),
  method: z.string().trim().min(10).max(4000),
  successCriteria: z.string().trim().min(10).max(2000),
  budgetEstimate: z.number().finite().nonnegative().optional().nullable(),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).optional().nullable(),
  timeboxDays: z.number().int().min(1).max(365),
}).superRefine((value, context) => {
  if ((value.budgetEstimate == null) !== (value.currency == null)) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Budget and currency must be supplied together', path: ['currency'] });
  }
});
const approvalSchema = z.object({ approvedBy: z.string().trim().min(1).max(120) });
const metricSchema = z.object({
  name: z.string().trim().min(1).max(120),
  value: z.union([z.number().finite(), z.string().trim().min(1).max(200)]),
  unit: z.string().trim().min(1).max(40),
  period: z.string().trim().min(1).max(120),
  evidenceRefs: z.array(z.string().trim().min(1).max(500)).max(30).optional(),
});
const resultSchema = z.object({
  outcome: z.enum(['confirmed', 'not_confirmed', 'inconclusive']),
  actualMetrics: z.array(metricSchema).max(50).optional(),
  successFactors: z.array(z.string().trim().min(1).max(1000)).max(30).optional(),
  failureFactors: z.array(z.string().trim().min(1).max(1000)).max(30).optional(),
  findings: z.string().trim().max(10000).optional().nullable(),
  evidence: z.array(z.unknown()).max(100).optional(),
  recordedBy: z.string().trim().min(1).max(120).optional().nullable(),
  occurredAt: z.string().datetime({ offset: true }).optional().nullable(),
});

export function registerOpportunityExperimentRoutes(
  app: FastifyInstance,
  repository = new OpportunityExperimentRepository(),
) {
  app.post('/api/opportunities/:id/experiments', async (request, reply) => {
    const id = idSchema.safeParse((request.params as { id: string }).id);
    const body = createSchema.safeParse(request.body);
    if (!id.success || !body.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: body.success ? undefined : body.error.issues });
    }
    try {
      const row = await repository.create({ opportunityId: id.data, ...body.data, currency: body.data.currency?.toUpperCase() });
      if (!row) return reply.code(404).send({ error: 'OPPORTUNITY_OR_VALIDATION_NOT_FOUND' });
      return reply.code(201).send(row);
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'EXPERIMENT_CREATE_UNAVAILABLE' });
    }
  });

  app.get('/api/opportunities/:id/experiments', async (request, reply) => {
    const id = idSchema.safeParse((request.params as { id: string }).id);
    if (!id.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    try { return await repository.list(id.data); }
    catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'EXPERIMENT_LIST_UNAVAILABLE' });
    }
  });

  app.post('/api/experiments/:id/approve', async (request, reply) => {
    const id = idSchema.safeParse((request.params as { id: string }).id);
    const body = approvalSchema.safeParse(request.body);
    if (!id.success || !body.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    try {
      const row = await repository.approve(id.data, body.data.approvedBy);
      if (!row) return reply.code(409).send({ error: 'EXPERIMENT_NOT_DRAFT' });
      return row;
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'EXPERIMENT_APPROVAL_UNAVAILABLE' });
    }
  });

  app.post('/api/experiments/:id/start', async (request, reply) => {
    const id = idSchema.safeParse((request.params as { id: string }).id);
    if (!id.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    try {
      const row = await repository.start(id.data);
      if (!row) return reply.code(409).send({ error: 'EXPERIMENT_NOT_APPROVED' });
      return row;
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'EXPERIMENT_START_UNAVAILABLE' });
    }
  });

  app.post('/api/experiments/:id/results', async (request, reply) => {
    const id = idSchema.safeParse((request.params as { id: string }).id);
    const body = resultSchema.safeParse(request.body);
    if (!id.success || !body.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: body.success ? undefined : body.error.issues });
    }
    try {
      const result = await repository.complete(id.data, body.data);
      if (!result) return reply.code(409).send({ error: 'EXPERIMENT_NOT_IN_PROGRESS' });
      return reply.code(201).send(result);
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'EXPERIMENT_RESULT_UNAVAILABLE' });
    }
  });
}
