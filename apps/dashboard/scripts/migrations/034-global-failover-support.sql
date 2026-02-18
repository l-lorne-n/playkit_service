-- Migration: 034-global-failover-support.sql
-- Description: Add global failover support with circuit breaker and event tracking
-- Supports per-model-type globalLastResort configuration
-- Author: Claude
-- Date: 2025-01-02

-- ============================================================================
-- 1. Global Failover Configuration Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS platform_failover_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key VARCHAR(100) UNIQUE NOT NULL,
  config_value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by UUID REFERENCES users(id)
);

-- Insert default configurations with per-model-type globalLastResort
INSERT INTO platform_failover_config (config_key, config_value, description)
VALUES
  ('global_last_resort', '{
    "enabled": true,
    "by_model_type": {
      "text": {"template_id": null, "model_name": null},
      "image": {"template_id": null, "model_name": null},
      "transcription": {"template_id": null, "model_name": null},
      "3d": {"template_id": null, "model_name": null}
    }
  }', 'Global fallback models by type when all providers fail'),

  ('circuit_breaker', '{
    "enabled": true,
    "failure_threshold": 5,
    "reset_timeout_ms": 60000,
    "half_open_max_attempts": 1
  }', 'Circuit breaker configuration for model-level failover')
ON CONFLICT (config_key) DO NOTHING;

COMMENT ON TABLE platform_failover_config IS 'Global configuration for failover system';

-- ============================================================================
-- 2. Failover Events Table (for analytics and debugging)
-- ============================================================================

CREATE TABLE IF NOT EXISTS failover_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Request context
  request_id VARCHAR(100) NOT NULL,
  game_id UUID REFERENCES games(id),

  -- Model information
  original_model VARCHAR(255) NOT NULL,
  actual_model VARCHAR(255) NOT NULL,
  model_type VARCHAR(50) NOT NULL CHECK (model_type IN ('text', 'image', 'transcription', '3d')),

  -- Event type
  event_type VARCHAR(50) NOT NULL CHECK (event_type IN (
    'provider_failover',      -- Switched to different provider within same model
    'model_circuit_open',     -- Model circuit breaker triggered
    'global_last_resort',     -- Fell back to global last resort model
    'all_failed'              -- All providers and global last resort failed
  )),

  -- Failure information
  failed_providers JSONB DEFAULT '[]'::jsonb,  -- [{templateId, provider, error, latencyMs, errorCategory}]
  error_category VARCHAR(50),  -- Primary error category: timeout, rate_limit, auth, network, server, etc

  -- Result
  success BOOLEAN NOT NULL,
  total_attempts INTEGER NOT NULL DEFAULT 1,
  total_latency_ms INTEGER,

  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_failover_events_game_time
ON failover_events(game_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_failover_events_model_time
ON failover_events(original_model, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_failover_events_type_time
ON failover_events(event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_failover_events_model_type
ON failover_events(model_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_failover_events_success
ON failover_events(success, created_at DESC);

-- Partial index for failed events (for alerting)
CREATE INDEX IF NOT EXISTS idx_failover_events_failures
ON failover_events(created_at DESC)
WHERE success = false;

COMMENT ON TABLE failover_events IS 'Tracks all failover events for analytics and debugging';
COMMENT ON COLUMN failover_events.model_type IS 'Type of model: text, image, transcription, 3d';
COMMENT ON COLUMN failover_events.failed_providers IS 'JSON array of failed provider attempts with error details';
COMMENT ON COLUMN failover_events.error_category IS 'Classified error type: timeout, rate_limit, auth, network, server, validation, moderation';

-- ============================================================================
-- 3. Add fallback_template_id to model_provider_groups (per-model override)
-- ============================================================================

ALTER TABLE model_provider_groups
ADD COLUMN IF NOT EXISTS fallback_template_id UUID REFERENCES platform_model_templates(id);

COMMENT ON COLUMN model_provider_groups.fallback_template_id IS 'Optional per-model fallback template (overrides global last resort)';

-- ============================================================================
-- 4. Create helper function for failover stats
-- ============================================================================

CREATE OR REPLACE FUNCTION get_failover_stats(
  p_start_time TIMESTAMP WITH TIME ZONE DEFAULT NOW() - INTERVAL '24 hours',
  p_end_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  p_game_id UUID DEFAULT NULL,
  p_model_type VARCHAR DEFAULT NULL
)
RETURNS TABLE (
  total_events BIGINT,
  success_count BIGINT,
  failure_count BIGINT,
  success_rate NUMERIC(5,2),
  avg_attempts NUMERIC(5,2),
  avg_latency_ms NUMERIC(10,2),
  by_event_type JSONB,
  by_error_category JSONB,
  by_model_type JSONB,
  top_failing_models JSONB
) AS $$
BEGIN
  RETURN QUERY
  WITH base_events AS (
    SELECT *
    FROM failover_events
    WHERE created_at BETWEEN p_start_time AND p_end_time
      AND (p_game_id IS NULL OR game_id = p_game_id)
      AND (p_model_type IS NULL OR model_type = p_model_type)
  ),
  event_type_stats AS (
    SELECT jsonb_object_agg(event_type, cnt) as data
    FROM (
      SELECT event_type, COUNT(*) as cnt
      FROM base_events
      GROUP BY event_type
    ) t
  ),
  error_category_stats AS (
    SELECT jsonb_object_agg(COALESCE(error_category, 'unknown'), cnt) as data
    FROM (
      SELECT error_category, COUNT(*) as cnt
      FROM base_events
      WHERE success = false
      GROUP BY error_category
    ) t
  ),
  model_type_stats AS (
    SELECT jsonb_object_agg(model_type, cnt) as data
    FROM (
      SELECT model_type, COUNT(*) as cnt
      FROM base_events
      GROUP BY model_type
    ) t
  ),
  failing_models AS (
    SELECT jsonb_agg(jsonb_build_object('model', original_model, 'failures', cnt, 'model_type', model_type)) as data
    FROM (
      SELECT original_model, model_type, COUNT(*) as cnt
      FROM base_events
      WHERE success = false
      GROUP BY original_model, model_type
      ORDER BY cnt DESC
      LIMIT 10
    ) t
  )
  SELECT
    COUNT(*)::BIGINT as total_events,
    COUNT(*) FILTER (WHERE success = true)::BIGINT as success_count,
    COUNT(*) FILTER (WHERE success = false)::BIGINT as failure_count,
    ROUND(
      100.0 * COUNT(*) FILTER (WHERE success = true) / NULLIF(COUNT(*), 0),
      2
    ) as success_rate,
    ROUND(AVG(total_attempts), 2) as avg_attempts,
    ROUND(AVG(total_latency_ms), 2) as avg_latency_ms,
    COALESCE((SELECT data FROM event_type_stats), '{}'::jsonb) as by_event_type,
    COALESCE((SELECT data FROM error_category_stats), '{}'::jsonb) as by_error_category,
    COALESCE((SELECT data FROM model_type_stats), '{}'::jsonb) as by_model_type,
    COALESCE((SELECT data FROM failing_models), '[]'::jsonb) as top_failing_models
  FROM base_events;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION get_failover_stats IS 'Get aggregated failover statistics for a time period, optionally filtered by model_type';

-- ============================================================================
-- 5. Verification
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE 'Migration 034-global-failover-support.sql completed successfully';
  RAISE NOTICE 'Created tables: platform_failover_config, failover_events';
  RAISE NOTICE 'Added column: model_provider_groups.fallback_template_id';
  RAISE NOTICE 'Created function: get_failover_stats()';
  RAISE NOTICE 'Global last resort now supports per-model-type configuration';
END $$;
