-- Add notification_settings column to games table.
--
-- Used by `/configure/notifications` (Studio) to persist:
--   - alert preferences (webhook URL, email, spend thresholds, daily budget)
--   - per-build receive preferences (dev gifts / billing / model availability)
--
-- Single JSONB column keeps the schema extensible: new preference keys land
-- under this object without further migrations.

ALTER TABLE games
  ADD COLUMN IF NOT EXISTS notification_settings JSONB NOT NULL DEFAULT '{}'::jsonb;
