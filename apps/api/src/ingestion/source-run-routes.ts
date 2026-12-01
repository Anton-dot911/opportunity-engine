import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { IngestionRepository, SourceRepository } from '@oe/database';
const paramsSchema=z.object({id:z.string().uuid()});
const querySchema=z.object({limit:z.coerce.number().int().min(1).max(50).default(20)});
export function registerSourceRunRoutes(app:FastifyInstance,sources=new SourceRepository(),ingestion=new IngestionRepository()):void {
 app.get('/api/sources/:id/runs',async(request,reply)=>{const p=paramsSchema.safeParse(request.params);const q=querySchema.safeParse(request.query);if(!p.success||!q.success)return reply.code(400).send({error:'VALIDATION_ERROR'});const source=await sources.getById(p.data.id);if(!source)return reply.code(404).send({error:'SOURCE_NOT_FOUND'});return ingestion.listRuns(source.id,q.data.limit);});
}
