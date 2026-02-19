-- Migration: Merge role_lookup_cache into users table
-- Date: 2026-02-20
-- Description: Add role + last_synced_at columns to users table,
--              migrate data from role_lookup_cache, then drop role_lookup_cache.

BEGIN;

-- Step 1: Add new columns to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP;

-- Step 2: Create index on role column
CREATE INDEX IF NOT EXISTS idx_users_role ON users USING btree (role);

-- Step 3: Migrate data from role_lookup_cache into users
-- For users that exist in both tables, update role + last_synced_at
UPDATE users u
SET
  role = rlc.role,
  last_synced_at = rlc.last_synced_at,
  updated_at = CURRENT_TIMESTAMP
FROM role_lookup_cache rlc
WHERE u.clerk_user_id = rlc.user_id;

-- For users that exist only in role_lookup_cache (not yet in users), insert them
INSERT INTO users (clerk_user_id, role, source, last_synced_at, created_at, updated_at)
SELECT
  rlc.user_id,
  rlc.role,
  'migration',
  rlc.last_synced_at,
  COALESCE(rlc.updated_at, CURRENT_TIMESTAMP),
  CURRENT_TIMESTAMP
FROM role_lookup_cache rlc
LEFT JOIN users u ON u.clerk_user_id = rlc.user_id
WHERE u.clerk_user_id IS NULL;

-- Step 4: Drop the old table
DROP TABLE IF EXISTS role_lookup_cache;

COMMIT;
