import { OpportunityResearchRepository, OpportunityResearchSourceRepository } from '@oe/database';
import { extractArticle, fetchArticleHtml } from '@oe/connectors';

export class ExternalResearchService {
  constructor(
    private readonly research = new OpportunityResearchRepository(),
    private readonly sources = new OpportunityResearchSourceRepository(),
    private readonly allowedHosts: string[] = [],
  ) {}

  async addSources(opportunityId: string, urls: string[]) {
    if (this.allowedHosts.length === 0) {
      throw Object.assign(new Error('RESEARCH_SOURCE_ALLOWLIST_NOT_CONFIGURED'), { code: 'RESEARCH_SOURCE_ALLOWLIST_NOT_CONFIGURED' });
    }
    const research = await this.research.create(opportunityId);
    if (!research) throw Object.assign(new Error('OPPORTUNITY_NOT_FOUND'), { code: 'OPPORTUNITY_NOT_FOUND' });

    const results = [];
    for (const sourceUrl of urls) {
      try {
        const fetched = await fetchArticleHtml(sourceUrl, { allowedHosts: this.allowedHosts });
        const article = extractArticle(fetched.html, fetched.url);
        if (!article.text.trim()) throw new Error('ARTICLE_TEXT_EMPTY');
        const saved = await this.sources.addFetched({
          opportunityId,
          researchId: research.id,
          sourceUrl,
          canonicalUrl: article.canonicalUrl,
          title: article.title,
          content: article.text,
          contentHash: article.contentHash,
          language: article.language,
          metadata: {
            provenance: {
              fetchedUrl: fetched.url,
              fetchedAt: new Date().toISOString(),
              contentType: fetched.contentType,
              extractor: article.extractor,
              extractionMethod: article.extractionMethod,
              byline: article.byline,
              siteName: article.siteName,
              publishedTime: article.publishedTime,
            },
          },
        });
        results.push({ sourceUrl, status: saved.duplicate ? 'duplicate' : 'stored', ...saved });
      } catch (error) {
        const code = error instanceof Error ? error.message : 'RESEARCH_SOURCE_FETCH_FAILED';
        results.push({ sourceUrl, status: 'failed', error: code.slice(0, 120) });
      }
    }
    return { opportunityId, researchId: research.id, requested: urls.length, results };
  }

  async listSources(opportunityId: string) {
    return this.sources.list(opportunityId);
  }
}
