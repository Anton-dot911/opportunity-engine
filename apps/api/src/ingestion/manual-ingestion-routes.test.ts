import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerManualIngestionRoutes } from './manual-ingestion-routes.js';

describe('manual ingestion routes', () => {
  const apps: ReturnType<typeof Fastify>[] = [];
  afterEach(async () => Promise.all(apps.splice(0).map((app) => app.close())));

  it('accepts a validated URL and returns its document identity', async () => {
    const app = Fastify(); apps.push(app);
    const addUrl = vi.fn().mockResolvedValue({ sourceId: 'source-1', documentId: 'doc-1', duplicate: false, processingStatus: 'pending' });
    registerManualIngestionRoutes(app, { addUrl, addUpload: vi.fn() } as never);
    const response = await app.inject({ method: 'POST', url: '/api/ingestion/url', payload: { name: 'Article', url: 'https://example.com/article' } });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ documentId: 'doc-1', processingStatus: 'pending' });
  });

  it('rejects unsupported upload formats before persistence', async () => {
    const app = Fastify(); apps.push(app);
    const addUpload = vi.fn();
    registerManualIngestionRoutes(app, { addUrl: vi.fn(), addUpload } as never);
    const response = await app.inject({ method: 'POST', url: '/api/ingestion/upload', payload: { name: 'PDF', fileName: 'file.pdf', mimeType: 'text/plain', content: 'body' } });
    expect(response.statusCode).toBe(400);
    expect(addUpload).not.toHaveBeenCalled();
  });
});
