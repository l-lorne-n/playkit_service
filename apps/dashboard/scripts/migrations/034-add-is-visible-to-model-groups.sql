-- Migration: 034-add-is-visible-to-model-groups.sql
-- Description: Add is_visible column to model_provider_groups for marketplace visibility control
-- Author: Claude
-- Date: 2025-01-02

-- Add is_visible column (controls whether model appears in marketplace/list endpoints)
-- Note: is_active controls routing, is_visible controls display
ALTER TABLE model_provider_groups
ADD COLUMN IF NOT EXISTS is_visible BOOLEAN DEFAULT true;

-- Add comment
COMMENT ON COLUMN model_provider_groups.is_visible IS 'Controls whether the model appears in marketplace and list model endpoints. Does not affect routing - hidden models can still be routed to.';
