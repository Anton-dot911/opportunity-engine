import Fastify from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import { SourceRepository } from '@oe/database';
import { env } from './config/env.js';
import { registerIngestionRoutes } from './ingestion/routes.js';
import { registerSourceRunRoutes } from './ingestion/source-run-routes.js';
import { registerManualIngestionRoutes } from './ingestion/manual-ingestion-routes.js';
import { registerDocumentProcessingRoutes } from './ingestion/document-processing-routes.js';
import { registerSignalRoutes } from './signals/signal-routes.js';
import { registerEntityRoutes } from './entities/entity-routes.js';
import { registerEntityMatchCandidateRoutes } from './entities/entity-match-candidate-routes.js';
import { registerHypothesisRoutes } from './hypotheses/hypothesis-routes.js';
import { registerContextRoutes } from './context/context-routes.js';
import { registerContextPackageRoutes } from './context/context-package-routes.js';
import { registerOpportunityRoutes } from './opportunities/opportunity-routes.js';
import { registerOpportunityValidationRoutes } from './opportunities/opportunity-validation-routes.js';
import { registerOpportunityResearchRoutes } from './opportunities/opportunity-research-routes.js';
import { registerOpportunityScoringRoutes } from './opportunities/opportunity-scoring-routes.js';
import { registerOpportunityRankingRoutes } from './opportunities/opportunity-ranking-routes.js';
import { registerOpportunityFeedbackRoutes } from './opportunities/opportunity-feedback-routes.js';
import { registerOpportunityExperimentRoutes } from './opportunities/opportunity-experiment-routes.js';
import { registerOpportunityLearningRoutes } from './learning/opportunity-learning-routes.js';
import { registerResearchLoopRoutes } from './research/research-loop-routes.js';
import { registerExternalResearchRoutes } from './research/external-research-routes.js';

const createSourceSchema = z.object({
  name: z.string().trim().min(1).max(160),
  type: z.enum(['url', 'rss', 'atom', 'upload', 'api']),
  locator: z.string().trim().min(1).max(2048),
  pollingIntervalSeconds: z.number().int().min(300).max(86400).nullable().optional(),
});

export function buildApp() {
  const app = Fastify({ logger: env.NODE_ENV !== 'test', trustProxy: true });
  const sources = new SourceRepository();

  void app.register(cors, { origin: env.WEB_ORIGIN });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'opportunity-engine-api',
    timestamp: new Date().toISOString(),
  }));

  app.get('/api/sources', async (_request, reply) => {
    try {
      return await sources.list();
    } catch (error) {
      app.log.error(error);
      return reply.code(503).send({ error: 'DATABASE_UNAVAILABLE' });
    }
  });

  app.post('/api/sources', async (request, reply) => {
    const parsed = createSourceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
    }
    if (parsed.data.pollingIntervalSeconds && !['rss', 'atom'].includes(parsed.data.type)) {
      return reply.code(422).send({ error: 'SCHEDULE_REQUIRES_FEED_SOURCE' });
    }

    try {
      return reply.code(201).send(await sources.create(parsed.data));
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        return reply.code(409).send({ error: 'SOURCE_ALREADY_EXISTS' });
      }
      app.log.error(error);
      return reply.code(503).send({ error: 'DATABASE_UNAVAILABLE' });
    }
  });

  registerIngestionRoutes(app);
  registerSourceRunRoutes(app, sources);
  registerManualIngestionRoutes(app);
  registerDocumentProcessingRoutes(app);
  registerSignalRoutes(app);
  registerEntityRoutes(app);
  registerEntityMatchCandidateRoutes(app);
  registerHypothesisRoutes(app);
  registerContextRoutes(app);
  registerContextPackageRoutes(app);
  registerOpportunityRoutes(app);
  registerOpportunityValidationRoutes(app);
  registerOpportunityResearchRoutes(app);
  registerOpportunityScoringRoutes(app);
  registerOpportunityRankingRoutes(app);
  registerOpportunityFeedbackRoutes(app);
  registerOpportunityExperimentRoutes(app);
  registerOpportunityLearningRoutes(app);
  registerResearchLoopRoutes(app);
  registerExternalResearchRoutes(app);

  return app;
}
