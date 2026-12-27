-- Shared provider limits apply across matches and backend replicas.
-- State holds expiring slots, counters and timestamps only. No keys or input text.
CREATE TABLE ai_capacity (
  group_id text PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE jobs ADD COLUMN queued_at timestamptz NOT NULL DEFAULT clock_timestamp();
