CREATE TABLE IF NOT EXISTS entity_match_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  left_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  right_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
  match_rule TEXT NOT NULL CHECK (match_rule = 'same_name_without_legal_suffix'),
  normalized_core_name TEXT NOT NULL CHECK (length(trim(normalized_core_name)) BETWEEN 2 AND 240),
  left_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  right_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'rejected', 'merged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  CHECK (left_entity_id <> right_entity_id),
  UNIQUE (left_entity_id, right_entity_id)
);

CREATE INDEX IF NOT EXISTS entity_match_candidates_pending_idx
  ON entity_match_candidates(created_at DESC)
  WHERE review_status = 'pending';

COMMENT ON TABLE entity_match_candidates IS
  'Conservative organization identity-match suggestions. Candidate generation is deterministic; no entity is merged automatically.';
