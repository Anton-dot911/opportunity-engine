ALTER TABLE sources ADD COLUMN IF NOT EXISTS next_poll_at TIMESTAMPTZ, ADD COLUMN IF NOT EXISTS scheduled_failure_count INTEGER NOT NULL DEFAULT 0 CHECK (scheduled_failure_count >= 0);
UPDATE sources SET next_poll_at = now() WHERE polling_interval_seconds IS NOT NULL AND next_poll_at IS NULL;
CREATE INDEX IF NOT EXISTS sources_due_schedule_idx ON sources(next_poll_at) WHERE enabled = TRUE AND polling_interval_seconds IS NOT NULL;
