-- Migration: 031-create-model-provider-groups.sql
-- Description: Create model_provider_groups table for multi-provider support
-- Author: Claude
-- Date: 2026-01-01

-- Create model_provider_groups table
CREATE TABLE IF NOT EXISTS model_provider_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Model identification
    model_name VARCHAR(255) NOT NULL UNIQUE,  -- Display name (e.g., "GPT-4o")
    model_type VARCHAR(50) DEFAULT 'text',    -- text, image, transcription, 3d
    description TEXT,

    -- Failover configuration
    enable_failover BOOLEAN DEFAULT true,
    max_failover_attempts INTEGER DEFAULT 3,
    failover_delay_ms INTEGER DEFAULT 500,

    -- Status
    is_active BOOLEAN DEFAULT true,

    -- Audit
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- Index for active groups lookup by model_name
CREATE INDEX IF NOT EXISTS idx_model_provider_groups_active
ON model_provider_groups(model_name)
WHERE is_active = true AND deleted_at IS NULL;

-- Index for model_type filtering
CREATE INDEX IF NOT EXISTS idx_model_provider_groups_model_type
ON model_provider_groups(model_type)
WHERE is_active = true AND deleted_at IS NULL;

-- Add comment
COMMENT ON TABLE model_provider_groups IS 'Groups multiple provider templates under a single model name for failover, load balancing, and A/B testing';
COMMENT ON COLUMN model_provider_groups.model_name IS 'The external model name that clients use to request this model';
COMMENT ON COLUMN model_provider_groups.model_type IS 'Type of model: text, image, transcription, 3d';
COMMENT ON COLUMN model_provider_groups.enable_failover IS 'Whether to automatically failover to other providers on error';
COMMENT ON COLUMN model_provider_groups.max_failover_attempts IS 'Maximum number of providers to try before giving up';
COMMENT ON COLUMN model_provider_groups.failover_delay_ms IS 'Delay in milliseconds between failover attempts';
