-- Migration: Move recharge_rate from game_currency_configs to iap_products
-- Description: 将充值转化率从游戏级别改为商品级别，支持阶梯优惠
-- Date: 2025-12-31

-- ============================================
-- 1. 为iap_products表添加per-product的recharge_rate
-- ============================================

ALTER TABLE iap_products
ADD COLUMN IF NOT EXISTS recharge_rate NUMERIC(5,4);

-- ============================================
-- 2. 从game_currency_configs复制现有的recharge_rate作为初始值
-- ============================================

UPDATE iap_products ip
SET recharge_rate = gcc.recharge_rate
FROM game_currency_configs gcc
WHERE ip.game_id = gcc.game_id
  AND ip.recharge_rate IS NULL;

-- ============================================
-- 3. 对于没有currency config的商品，根据渠道类型设置默认值
-- standalone = 1.0 (100%), 其他渠道 = 0.65 (65%)
-- ============================================

UPDATE iap_products ip
SET recharge_rate = CASE
  WHEN g.channel_type = 'standalone' OR g.channel_type IS NULL THEN 1.0
  ELSE 0.65
END
FROM games g
WHERE ip.game_id = g.id
  AND ip.recharge_rate IS NULL;

-- ============================================
-- 4. 设置NOT NULL约束和默认值
-- ============================================

ALTER TABLE iap_products
ALTER COLUMN recharge_rate SET NOT NULL,
ALTER COLUMN recharge_rate SET DEFAULT 0.65;

-- ============================================
-- 5. 删除game_currency_configs中的旧recharge_rate字段
-- ============================================

ALTER TABLE game_currency_configs
DROP COLUMN IF EXISTS recharge_rate;

-- ============================================
-- 6. 添加字段注释
-- ============================================

COMMENT ON COLUMN iap_products.recharge_rate IS '该商品的充值转化率(0-1)，如0.65表示充$1到账$0.65。支持阶梯优惠：高价商品可设更高转化率。';

-- ============================================
-- 验证迁移
-- ============================================

DO $$
BEGIN
    -- 检查iap_products.recharge_rate是否存在
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'iap_products' AND column_name = 'recharge_rate'
    ) THEN
        RAISE NOTICE 'SUCCESS: iap_products.recharge_rate column added';
    ELSE
        RAISE EXCEPTION 'FAILED: iap_products.recharge_rate column not found';
    END IF;

    -- 检查game_currency_configs.recharge_rate是否已删除
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'game_currency_configs' AND column_name = 'recharge_rate'
    ) THEN
        RAISE NOTICE 'SUCCESS: game_currency_configs.recharge_rate column removed';
    ELSE
        RAISE NOTICE 'WARNING: game_currency_configs.recharge_rate column still exists';
    END IF;
END $$;
