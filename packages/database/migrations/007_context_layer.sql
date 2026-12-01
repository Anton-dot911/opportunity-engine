DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name = 'context_items'
      AND column_name = 'epistemic_status'
  ) THEN
    ALTER TABLE context_items RENAME TO context_items_legacy;
    ALTER TABLE context_items_legacy RENAME CONSTRAINT context_items_pkey TO context_items_legacy_pkey;
    ALTER INDEX IF EXISTS context_items_type_recorded_idx RENAME TO context_items_legacy_type_recorded_idx;
    ALTER INDEX IF EXISTS context_items_payload_idx RENAME TO context_items_legacy_payload_idx;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS context_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  context_key TEXT NOT NULL UNIQUE,
  item_type TEXT NOT NULL,
  title TEXT NOT NULL,
  content JSONB NOT NULL,
  provenance JSONB NOT NULL DEFAULT '{}'::jsonb,
  priority INTEGER NOT NULL DEFAULT 50 CHECK (priority BETWEEN 0 AND 100),
  confidence NUMERIC(4,3) NOT NULL DEFAULT 0.5 CHECK (confidence BETWEEN 0 AND 1),
  status TEXT NOT NULL DEFAULT 'review' CHECK (status IN ('draft', 'review', 'active', 'rejected', 'expired')),
  tags TEXT[] NOT NULL DEFAULT '{}',
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF to_regclass('context_items_legacy') IS NOT NULL THEN
    INSERT INTO context_items (
      id, context_key, item_type, title, content, provenance, priority,
      confidence, status, tags, valid_from, valid_until, created_at, updated_at
    )
    SELECT
      id,
      'legacy:' || id::text,
      item_type,
      LEFT(statement, 240),
      jsonb_build_object('statement', statement, 'payload', payload),
      provenance,
      50,
      COALESCE(confidence, 0.5),
      CASE WHEN epistemic_status = 'rejected' THEN 'rejected' ELSE 'review' END,
      '{}',
      valid_from,
      valid_to,
      recorded_at,
      recorded_at
    FROM context_items_legacy
    ON CONFLICT (context_key) DO NOTHING;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS context_items_v2_status_priority_idx
  ON context_items(status, priority DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS context_items_v2_type_idx ON context_items(item_type);
CREATE INDEX IF NOT EXISTS context_items_v2_tags_idx ON context_items USING GIN(tags);
