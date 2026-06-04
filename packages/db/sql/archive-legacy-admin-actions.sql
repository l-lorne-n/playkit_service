-- 归档 admin_actions 中的历史污染行（非员工操作）到 admin_actions_legacy 后删除。
--
-- 背景：P0 审计整治之前，玩家事件（钱包兑换/领取/充值）与系统/角色同步事件被误写进
-- admin_actions。它们不是后台员工操作。运行时写入侧已停止污染（见
-- packages/db/src/operations/admin.ts 的 LEGACY_NON_STAFF_ACTION_TYPES），
-- 应用层也已在查询中过滤这些行；本脚本把历史数据从主表搬走，让表本身也干净。
--
-- 在 Postgres 上执行一次即可（事务内，安全）。执行前可先把下面 BEGIN..COMMIT 改成
-- BEGIN..ROLLBACK 跑一遍 + SELECT count(*) 预览将搬走多少行。

BEGIN;

-- 归档表：结构与 admin_actions 一致（含索引/约束/默认值）。
CREATE TABLE IF NOT EXISTS admin_actions_legacy (LIKE admin_actions INCLUDING ALL);

-- 原子地：从主表删除污染行并写入归档表。
WITH moved AS (
  DELETE FROM admin_actions
  WHERE action_type IN (
    -- 玩家事件
    'wallet_gift_code_redeem',
    'wallet_developer_gift_claim',
    'wallet_recharge_checkout',
    -- 系统 / 角色同步事件
    'user_signup_with_role',
    'user_role_updated_via_clerk',
    'member_left_org_tokens_revoked',
    'upgrade_role'
  )
  OR admin_user_id = 'system'
  RETURNING *
)
INSERT INTO admin_actions_legacy SELECT * FROM moved;

COMMIT;

-- 预览（可选，单独执行）：还剩多少污染行没清（应为 0）
-- SELECT count(*) FROM admin_actions
-- WHERE action_type IN (
--   'wallet_gift_code_redeem','wallet_developer_gift_claim','wallet_recharge_checkout',
--   'user_signup_with_role','user_role_updated_via_clerk',
--   'member_left_org_tokens_revoked','upgrade_role'
-- ) OR admin_user_id = 'system';
