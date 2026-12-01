import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ManualIngestionService } from './manual-ingestion-service.js';

const validateArticleUrl = vi.hoisted(() => vi.fn());
vi.mock('@oe/connectors', () => ({ validateArticleUrl }));

describe('ManualIngestionService', () => {
  const repository = { addUrl: vi.fn(), addUpload: vi.fn(), linkToOpportunity: vi.fn() };
  let service: ManualIngestionService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ManualIngestionService(repository as never);
    validateArticleUrl.mockResolvedValue(new URL('https://example.com/article'));
  });

  it('links a processed document to an opportunity research record', async () => {
    repository.linkToOpportunity.mockResolvedValue({ documentId: 'doc-3', researchId: 'research-1', duplicate: false });
    await expect(service.linkToOpportunity({ opportunityId: 'opp-1', documentId: 'doc-3' })).resolves.toMatchObject({ documentId: 'doc-3' });
    expect(repository.linkToOpportunity).toHaveBeenCalledWith({ opportunityId: 'opp-1', documentId: 'doc-3' });
  });

  it('validates and registers operator URLs', async () => {
    repository.addUrl.mockResolvedValue({ documentId: 'doc-1', duplicate: false, processingStatus: 'pending' });
    await expect(service.addUrl({ name: ' Example ', url: 'https://example.com/article' })).resolves.toMatchObject({ documentId: 'doc-1' });
    expect(validateArticleUrl).toHaveBeenCalledWith('https://example.com/article');
    expect(repository.addUrl).toHaveBeenCalledWith({ name: 'Example', url: 'https://example.com/article' });
  });

  it('stores normalized text uploads and hashes through the repository', async () => {
    repository.addUpload.mockResolvedValue({ documentId: 'doc-2', duplicate: false, processingStatus: 'processed' });
    await service.addUpload({ name: 'Notes', fileName: 'notes.md', mimeType: 'text/markdown', content: 'Line 1\r\nLine 2' });
    expect(repository.addUpload).toHaveBeenCalledWith(expect.objectContaining({ content: 'Line 1\nLine 2' }));
  });

  it('rejects unsupported file formats and oversized content', async () => {
    await expect(service.addUpload({ name: 'PDF', fileName: 'file.pdf', mimeType: 'application/pdf', content: 'text' })).rejects.toMatchObject({ code: 'UNSUPPORTED_DOCUMENT_TYPE' });
    await expect(service.addUpload({ name: 'Large', fileName: 'large.txt', mimeType: 'text/plain', content: 'x'.repeat(100_001) })).rejects.toMatchObject({ code: 'DOCUMENT_CONTENT_TOO_LARGE' });
    expect(repository.addUpload).not.toHaveBeenCalled();
  });
});
