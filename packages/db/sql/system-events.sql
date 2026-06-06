-- system_events：系统发起的非员工平台事件（角色自动升级、Clerk 角色同步、离组吊销
-- 令牌、edu 升级、onboarding 升级等）。与 admin_actions（员工审计）分开。
--
-- 本脚本同时把历史「污染」行从 admin_actions 归位：
--   · 系统事件  → 迁入 system_events（保留，不删）
--   · 玩家财务事件（兑换/领赠/充值）→ unified_transactions 已有权威记录，
--     这里把 admin_actions 中的冗余副本归档到 admin_actions_legacy（不硬删）
--
-- 在 Postgres 上执行一次即可。

-- 1) 建表 -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_events (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type      varchar(100) NOT NULL,
    actor           varchar(255) NOT NULL DEFAULT 'system',
    subject_user_id varchar(255),
    target_type     varchar(50),
    target_id       varchar(255),
    details         jsonb,
    created_at      timestamptz DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_system_events_created ON system_events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_events_subject ON system_events (subject_user_id);
CREATE INDEX IF NOT EXISTS idx_system_events_type    ON system_events (event_type);

-- 2) 迁移历史系统事件：admin_actions → system_events -------------------------
BEGIN;
WITH moved AS (
  DELETE FROM admin_actions
  WHERE action_type IN (
    'user_signup_with_role',
    'user_role_updated_via_clerk',
    'member_left_org_tokens_revoked',
    'upgrade_role'
  )
  OR admin_user_id = 'system'
  RETURNING *
)
INSERT INTO system_events (event_type, actor, subject_user_id, target_type, target_id, details, created_at)
SELECT
  action_type,
  admin_user_id,
  CASE WHEN target_type = 'user' THEN target_id ELSE NULL END,
  target_type,
  target_id,
  details,
  created_at
FROM moved;
COMMIT;

-- 3) 归档历史玩家财务事件（账本已有权威记录）→ admin_actions_legacy ----------
BEGIN;
CREATE TABLE IF NOT EXISTS admin_actions_legacy (LIKE admin_actions INCLUDING ALL);
WITH moved AS (
  DELETE FROM admin_actions
  WHERE action_type IN (
    'wallet_gift_code_redeem',
    'wallet_developer_gift_claim',
    'wallet_recharge_checkout'
  )
  RETURNING *
)
INSERT INTO admin_actions_legacy SELECT * FROM moved;
COMMIT;

-- 预览（可选）：执行后 admin_actions 应只剩员工操作
-- SELECT count(*) FROM admin_actions
-- WHERE admin_user_id = 'system' OR action_type IN (
--   'user_signup_with_role','user_role_updated_via_clerk','member_left_org_tokens_revoked',
--   'upgrade_role','wallet_gift_code_redeem','wallet_developer_gift_claim','wallet_recharge_checkout'
-- );  -- 期望 0
