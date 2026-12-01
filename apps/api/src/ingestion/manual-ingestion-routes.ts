import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ManualIngestionService } from './manual-ingestion-service.js';

const linkParamsSchema = z.object({ id: z.string().uuid() });
const linkSchema = z.object({ documentId: z.string().uuid() });
const urlSchema = z.object({
  name: z.string().trim().min(1).max(160),
  url: z.string().url().max(2048),
});
const uploadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(['text/plain', 'text/markdown', 'text/x-markdown']),
  content: z.string().min(1).max(100_000),
}).refine((input) => ['txt', 'md', 'markdown'].includes(input.fileName.toLowerCase().split('.').pop() ?? ''), {
  message: 'UNSUPPORTED_DOCUMENT_TYPE', path: ['fileName'],
});

export function registerManualIngestionRoutes(
  app: FastifyInstance,
  service = new ManualIngestionService(),
): void {
  app.post('/api/opportunities/:id/research/documents', async (request, reply) => {
    const params = linkParamsSchema.safeParse(request.params);
    const body = linkSchema.safeParse(request.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: 'VALIDATION_ERROR' });
    try {
      return reply.code(201).send(await service.linkToOpportunity({ opportunityId: params.data.id, documentId: body.data.documentId }));
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : '';
      if (code === 'OPPORTUNITY_NOT_FOUND' || code === 'DOCUMENT_NOT_FOUND') return reply.code(404).send({ error: code });
      if (code === 'DOCUMENT_NOT_PROCESSED') return reply.code(409).send({ error: code });
      app.log.error(error);
      return reply.code(503).send({ error: 'MANUAL_INGESTION_UNAVAILABLE' });
    }
  });

  app.post('/api/ingestion/url', async (request, reply) => {
    const parsed = urlSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
    try {
      return reply.code(201).send(await service.addUrl(parsed.data));
    } catch (error) {
      const code = error instanceof Error ? error.message : 'MANUAL_INGESTION_FAILED';
      if (code === 'Invalid article URL' || code.includes('Only HTTP') || code.includes('credentials') || code.includes('private, reserved')) {
        return reply.code(400).send({ error: 'URL_NOT_ALLOWED', reason: code });
      }
      app.log.error(error);
      return reply.code(503).send({ error: 'MANUAL_INGESTION_UNAVAILABLE' });
    }
  });

  app.post('/api/ingestion/upload', async (request, reply) => {
    const parsed = uploadSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
    try {
      return reply.code(201).send(await service.addUpload(parsed.data));
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : '';
      if (['UNSUPPORTED_DOCUMENT_TYPE', 'DOCUMENT_CONTENT_EMPTY', 'DOCUMENT_CONTENT_TOO_LARGE'].includes(code)) {
        return reply.code(400).send({ error: code });
      }
      app.log.error(error);
      return reply.code(503).send({ error: 'MANUAL_INGESTION_UNAVAILABLE' });
    }
  });
}
