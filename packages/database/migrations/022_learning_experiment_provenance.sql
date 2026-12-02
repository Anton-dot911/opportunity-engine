ALTER TABLE opportunity_learning_insights
  ADD COLUMN IF NOT EXISTS experiment_result_ids JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN opportunity_learning_insights.experiment_result_ids IS
  'IDs of completed immutable experiment results supporting this insight; legacy feedback-only insights have an empty array.';
