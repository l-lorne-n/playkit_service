-- games.user_id → initial_created_by 改名 + owner_id 成为权威（NOT NULL）
--
-- 语义澄清：
--   · owner_id          = 权威所有者（个人 user_xxx / 组织 org_xxx）。计费、鉴权一律以此为准。
--   · initial_created_by = 最初创建该游戏的用户。仅作溯源，永不参与计费/鉴权。
--
-- 历史上 user_id 既被当"创建人"又被误当"所有者"。组织游戏的扣款必须走组织钱包
-- （owner_id=org_xxx），绝不能扣到创建者个人钱包。本次把 owner_id 回填齐、设为 NOT NULL，
-- 应用层随之全部改用纯 owner_id。
--
-- 在 Postgres 上执行一次（事务内，安全）。务必与对应代码版本一同上线。

BEGIN;

-- 1) 回填：历史个人游戏 owner_id 为空 → 用创建者本人（personal workspace owner = 该用户）。
--    组织游戏的 owner_id 早已是 org_xxx，不受影响。
UPDATE games SET owner_id = user_id WHERE owner_id IS NULL;

-- 2) owner_id 成为权威，禁止再为空。
ALTER TABLE games ALTER COLUMN owner_id SET NOT NULL;

-- 3) 列改名：user_id → initial_created_by（语义显式化，杜绝再被误当所有者）。
ALTER TABLE games RENAME COLUMN user_id TO initial_created_by;

-- 4) 同步重命名相关索引。
ALTER INDEX IF EXISTS idx_games_user_id RENAME TO idx_games_initial_created_by;
ALTER INDEX IF EXISTS idx_games_user_id_not_deleted RENAME TO idx_games_initial_created_by_not_deleted;

COMMIT;
