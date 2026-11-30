CREATE TABLE IF NOT EXISTS opportunity_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id UUID NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE,
  validation_id UUID NULL REFERENCES opportunity_validations(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  hypothesis TEXT NOT NULL CHECK (length(trim(hypothesis)) BETWEEN 10 AND 2000),
  method TEXT NOT NULL CHECK (length(trim(method)) BETWEEN 10 AND 4000),
  success_criteria TEXT NOT NULL CHECK (length(trim(success_criteria)) BETWEEN 10 AND 2000),
  budget_estimate NUMERIC(14,2) CHECK (budget_estimate IS NULL OR budget_estimate >= 0),
  currency CHAR(3),
  timebox_days INTEGER NOT NULL CHECK (timebox_days BETWEEN 1 AND 365),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','approved','in_progress','completed','cancelled')),
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((budget_estimate IS NULL AND currency IS NULL) OR (budget_estimate IS NOT NULL AND currency IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS opportunity_experiments_opportunity_idx
  ON opportunity_experiments(opportunity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS opportunity_experiments_status_idx
  ON opportunity_experiments(status, created_at DESC);

CREATE TABLE IF NOT EXISTS opportunity_experiment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  experiment_id UUID NOT NULL UNIQUE REFERENCES opportunity_experiments(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('confirmed','not_confirmed','inconclusive')),
  actual_metrics JSONB NOT NULL DEFAULT '[]'::jsonb,
  success_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
  failure_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
  findings TEXT,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  recorded_by TEXT,
  occurred_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS opportunity_experiment_results_created_idx
  ON opportunity_experiment_results(created_at DESC);
ALTER TABLE opportunity_feedback
  ADD COLUMN IF NOT EXISTS experiment_id UUID NULL REFERENCES opportunity_experiments(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS opportunity_feedback_experiment_unique
  ON opportunity_feedback(experiment_id) WHERE experiment_id IS NOT NULL;
