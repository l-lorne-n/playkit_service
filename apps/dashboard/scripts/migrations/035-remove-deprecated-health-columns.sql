-- Migration: Remove deprecated health tracking columns from platform_model_templates
-- Date: 2026-01-03
-- Reason: Health tracking has been migrated to Redis for real-time updates
--         These database columns are no longer used and cause confusion

-- Remove deprecated columns
ALTER TABLE platform_model_templates
  DROP COLUMN IF EXISTS consecutive_failures,
  DROP COLUMN IF EXISTS last_failure_at,
  DROP COLUMN IF EXISTS last_success_at,
  DROP COLUMN IF EXISTS avg_latency_ms;

-- Note: Health tracking is now handled by Redis with keys:
--   provider:health:{templateId}:failures     - Failure count (auto-expires in 1 hour)
--   provider:health:{templateId}:last_failure - Last failure timestamp
--   provider:health:{templateId}:latency      - Average latency (EMA)
--
-- Benefits of Redis-based tracking:
--   1. Real-time updates without database writes
--   2. Automatic expiration (1 hour) - no manual cleanup needed
--   3. No stale data issues
--   4. Better performance for high-frequency updates
