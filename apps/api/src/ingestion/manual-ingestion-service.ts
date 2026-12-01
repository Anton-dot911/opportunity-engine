import { ManualIngestionRepository } from '@oe/database';
import { validateArticleUrl } from '@oe/connectors';

const MAX_DOCUMENT_CHARACTERS = 100_000;
const ALLOWED_MIME_TYPES = new Set(['text/plain', 'text/markdown', 'text/x-markdown']);

export class ManualIngestionService {
  constructor(private readonly repository = new ManualIngestionRepository()) {}

  async linkToOpportunity(input: { opportunityId: string; documentId: string }) {
    return this.repository.linkToOpportunity(input);
  }

  async addUrl(input: { name: string; url: string }) {
    const url = await validateArticleUrl(input.url);
    return this.repository.addUrl({ name: input.name.trim(), url: url.toString() });
  }

  async addUpload(input: { name: string; fileName: string; mimeType: string; content: string }) {
    const extension = input.fileName.toLowerCase().split('.').pop();
    if (!['txt', 'md', 'markdown'].includes(extension ?? '') || !ALLOWED_MIME_TYPES.has(input.mimeType)) {
      throw Object.assign(new Error('UNSUPPORTED_DOCUMENT_TYPE'), { code: 'UNSUPPORTED_DOCUMENT_TYPE' });
    }
    const content = input.content.replace(/\r\n?/g, '\n').trim();
    if (!content) throw Object.assign(new Error('DOCUMENT_CONTENT_EMPTY'), { code: 'DOCUMENT_CONTENT_EMPTY' });
    if (content.length > MAX_DOCUMENT_CHARACTERS) {
      throw Object.assign(new Error('DOCUMENT_CONTENT_TOO_LARGE'), { code: 'DOCUMENT_CONTENT_TOO_LARGE' });
    }
    return this.repository.addUpload({ ...input, name: input.name.trim(), content });
  }
}
