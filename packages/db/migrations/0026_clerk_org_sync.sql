-- Clerk → DB sync: enrich users with identity, add organizations + members
-- mirror tables (synced from Clerk via the webhook + one-time backfill).
-- Additive only: new nullable columns + new tables, no backfill, no data change.

ALTER TABLE users ADD COLUMN IF NOT EXISTS email varchar(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS name varchar(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone varchar(50);

CREATE INDEX IF NOT EXISTS idx_users_email ON users USING btree (email) WHERE (email IS NOT NULL);

CREATE TABLE IF NOT EXISTS organizations (
  clerk_org_id   varchar(255) PRIMARY KEY NOT NULL,
  name           varchar(255),
  slug           varchar(255),
  image_url      text,
  created_by     varchar(255),
  last_synced_at timestamptz DEFAULT CURRENT_TIMESTAMP,
  created_at     timestamptz DEFAULT CURRENT_TIMESTAMP,
  updated_at     timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_organizations_created_at ON organizations USING btree (created_at DESC);

CREATE TABLE IF NOT EXISTS organization_members (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  clerk_org_id   varchar(255) NOT NULL,
  clerk_user_id  varchar(255) NOT NULL,
  role           varchar(100),
  last_synced_at timestamptz DEFAULT CURRENT_TIMESTAMP,
  created_at     timestamptz DEFAULT CURRENT_TIMESTAMP,
  updated_at     timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS organization_members_org_user_key
  ON organization_members USING btree (clerk_org_id, clerk_user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org ON organization_members USING btree (clerk_org_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user ON organization_members USING btree (clerk_user_id);
