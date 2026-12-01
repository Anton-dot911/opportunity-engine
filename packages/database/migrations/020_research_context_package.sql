ALTER TABLE opportunity_research_runs
  ADD COLUMN IF NOT EXISTS context_package_id UUID
  REFERENCES context_packages(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS opportunity_research_runs_context_package_idx
  ON opportunity_research_runs(context_package_id)
  WHERE context_package_id IS NOT NULL;
