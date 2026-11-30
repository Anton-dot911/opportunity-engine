CREATE TABLE IF NOT EXISTS opportunity_research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  research_id UUID NOT NULL REFERENCES opportunity_research(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  source_url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  title TEXT NULL,
  content_hash TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (opportunity_id, document_id),
  UNIQUE (opportunity_id, content_hash)
);
CREATE INDEX IF NOT EXISTS opportunity_research_sources_research_idx
  ON opportunity_research_sources(research_id, fetched_at DESC);
