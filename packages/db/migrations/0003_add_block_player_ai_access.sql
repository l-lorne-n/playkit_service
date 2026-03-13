-- Add block_player_ai_access column to games table
-- When enabled, player tokens cannot access standard AI endpoints (/ai)
-- but microbackend access remains unaffected
ALTER TABLE games ADD COLUMN IF NOT EXISTS block_player_ai_access BOOLEAN DEFAULT false;
