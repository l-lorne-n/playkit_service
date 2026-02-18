-- Migration: Rename total_cost_cny to total_cost_usd in model_usage table
-- This aligns with the codebase which uses USD as the standard currency
-- The column was missed during the original USD migration (020-migrate-credit-snapshot-to-usd.sql)

-- Rename the column
ALTER TABLE model_usage
RENAME COLUMN total_cost_cny TO total_cost_usd;

-- Add a comment for documentation
COMMENT ON COLUMN model_usage.total_cost_usd IS 'Total cost in USD for this API call';
