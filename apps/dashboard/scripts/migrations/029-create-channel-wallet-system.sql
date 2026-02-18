-- Migration: Create Channel Wallet System
-- Description: 为非独立分发渠道创建渠道专属玩家钱包、货币配置、内购商品和Steam交易记录表
-- Date: 2025-12-30

-- ============================================
-- 1. 渠道玩家钱包表 (channel_player_wallets)
-- ============================================
-- 用于非standalone渠道的玩家，每个channel独立钱包

CREATE TABLE IF NOT EXISTS channel_player_wallets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,  -- channel (game) ID
    user_id character varying(255) NOT NULL,                        -- 玩家ID

    -- 余额信息 (USD) - 8位小数精度支持微额交易
    balance_usd numeric(16,8) NOT NULL DEFAULT 0.00000000,

    -- 累计统计 (USD)
    total_recharged_usd numeric(16,8) NOT NULL DEFAULT 0.00000000,
    total_consumed_usd numeric(16,8) NOT NULL DEFAULT 0.00000000,

    -- 账户状态
    is_active boolean NOT NULL DEFAULT true,

    -- 时间戳
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,

    -- 每个玩家在每个渠道只能有一个钱包
    CONSTRAINT unique_channel_wallet_game_user UNIQUE(game_id, user_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_channel_wallets_game_id ON channel_player_wallets(game_id);
CREATE INDEX IF NOT EXISTS idx_channel_wallets_user_id ON channel_player_wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_wallets_active ON channel_player_wallets(is_active);

-- 更新时间触发器
CREATE OR REPLACE FUNCTION update_channel_wallet_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS trigger_channel_wallet_updated_at ON channel_player_wallets;
CREATE TRIGGER trigger_channel_wallet_updated_at
    BEFORE UPDATE ON channel_player_wallets
    FOR EACH ROW
    EXECUTE FUNCTION update_channel_wallet_timestamp();

-- 表注释
COMMENT ON TABLE channel_player_wallets IS '渠道玩家钱包表 - 为非standalone渠道的玩家提供独立钱包';
COMMENT ON COLUMN channel_player_wallets.game_id IS '渠道(game) ID';
COMMENT ON COLUMN channel_player_wallets.user_id IS '玩家用户ID';
COMMENT ON COLUMN channel_player_wallets.balance_usd IS '当前余额(美元)';
COMMENT ON COLUMN channel_player_wallets.total_recharged_usd IS '累计充值金额(美元)';
COMMENT ON COLUMN channel_player_wallets.total_consumed_usd IS '累计消费金额(美元)';

-- ============================================
-- 2. 渠道钱包交易记录表 (channel_wallet_transactions)
-- ============================================

CREATE TABLE IF NOT EXISTS channel_wallet_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id uuid NOT NULL REFERENCES channel_player_wallets(id) ON DELETE CASCADE,
    game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,  -- 冗余字段便于查询
    user_id character varying(255) NOT NULL,                        -- 冗余字段便于查询

    -- 交易类型
    transaction_type character varying(50) NOT NULL,
    -- 'recharge' - 通过IAP充值
    -- 'consumption' - AI调用消费
    -- 'refund' - Steam退款
    -- 'chargeback' - Steam拒付
    -- 'adjustment' - 管理员调整

    -- 金额信息 (USD) - 8位小数精度
    amount_usd numeric(16,8) NOT NULL,         -- 金额（正数为入账，负数为出账）
    balance_before_usd numeric(16,8) NOT NULL, -- 交易前余额
    balance_after_usd numeric(16,8) NOT NULL,  -- 交易后余额

    -- 关联信息
    model_usage_id uuid REFERENCES model_usage(id) ON DELETE SET NULL,
    steam_transaction_id uuid,  -- 关联的Steam交易ID（如果适用）

    -- 消费详情（API调用时使用）
    model_name text,
    provider text,
    prompt_tokens integer,
    completion_tokens integer,
    total_tokens integer,

    -- 其他
    description text,
    reference_id character varying(255),  -- 外部参考ID（如Steam OrderID）
    metadata jsonb,

    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_wallet_id ON channel_wallet_transactions(wallet_id);
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_game_id ON channel_wallet_transactions(game_id);
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_user_id ON channel_wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_type ON channel_wallet_transactions(transaction_type);
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_created_at ON channel_wallet_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_channel_wallet_txn_reference ON channel_wallet_transactions(reference_id);

-- 表注释
COMMENT ON TABLE channel_wallet_transactions IS '渠道钱包交易记录表 - 记录渠道玩家钱包的所有交易';
COMMENT ON COLUMN channel_wallet_transactions.amount_usd IS '交易金额(美元)，正数为入账，负数为出账';

-- ============================================
-- 3. 游戏货币配置表 (game_currency_configs)
-- ============================================
-- 配置USD到显示数值的汇率，货币名称由游戏客户端自定义

CREATE TABLE IF NOT EXISTS game_currency_configs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE UNIQUE,

    -- 显示汇率（用于on_demand模式的余额显示）
    usd_to_display_rate numeric(16,8) NOT NULL DEFAULT 100,  -- 1 USD = X 显示单位
    -- 例如: 玩家钱包$0.65 → 显示为"65"（游戏客户端自定义叫"宝石"或其他）

    -- 充值转化率（考虑渠道抽成后的实际到账比例）
    recharge_rate numeric(5,4) NOT NULL DEFAULT 0.6500,  -- 充值$1实际获得$0.65价值
    -- Steam抽成约30%，加上其他成本，默认设为65%

    -- 时间戳
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_game_currency_configs_game_id ON game_currency_configs(game_id);

-- 更新时间触发器
CREATE OR REPLACE FUNCTION update_game_currency_config_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS trigger_game_currency_config_updated_at ON game_currency_configs;
CREATE TRIGGER trigger_game_currency_config_updated_at
    BEFORE UPDATE ON game_currency_configs
    FOR EACH ROW
    EXECUTE FUNCTION update_game_currency_config_timestamp();

-- 表注释
COMMENT ON TABLE game_currency_configs IS '游戏货币配置表 - 配置USD到显示数值的汇率';
COMMENT ON COLUMN game_currency_configs.usd_to_display_rate IS '1 USD = X 显示单位，用于余额显示转换';
COMMENT ON COLUMN game_currency_configs.recharge_rate IS '充值转化率，考虑平台抽成后的实际到账比例';

-- ============================================
-- 4. 内购商品表 (iap_products)
-- ============================================
-- 配置用于充值玩家钱包的SKU

CREATE TABLE IF NOT EXISTS iap_products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,  -- channel ID

    -- SKU标识
    sku character varying(150) NOT NULL,       -- 本平台的SKU
    name character varying(255) NOT NULL,      -- 显示名称（如"100宝石"）
    description text,                           -- 描述

    -- 定价
    price_usd numeric(10,2) NOT NULL,          -- 售价（USD）
    credits_amount numeric(16,8) NOT NULL,     -- 充值到钱包的USD金额（扣除抽成后）
    display_amount numeric(16,2) NOT NULL,     -- 显示给玩家的数量（换算后）

    -- 平台特定Product ID（仅需当前channel对应平台的ID）
    -- Steam: 不需要预配置Product ID，此字段留空
    -- iOS: App Store Connect中的Product ID
    -- Android: Play Console中的Product ID
    -- Epic: Epic Developer Portal中的Offer ID
    platform_product_id character varying(255),

    -- 状态
    is_active boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,

    -- 时间戳
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,

    -- 每个渠道的SKU必须唯一
    CONSTRAINT unique_iap_product_game_sku UNIQUE(game_id, sku)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_iap_products_game_id ON iap_products(game_id);
CREATE INDEX IF NOT EXISTS idx_iap_products_active ON iap_products(is_active);
CREATE INDEX IF NOT EXISTS idx_iap_products_sort ON iap_products(game_id, sort_order);

-- 更新时间触发器
CREATE OR REPLACE FUNCTION update_iap_product_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS trigger_iap_product_updated_at ON iap_products;
CREATE TRIGGER trigger_iap_product_updated_at
    BEFORE UPDATE ON iap_products
    FOR EACH ROW
    EXECUTE FUNCTION update_iap_product_timestamp();

-- 表注释
COMMENT ON TABLE iap_products IS '内购商品表 - 配置用于充值玩家钱包的SKU';
COMMENT ON COLUMN iap_products.sku IS '本平台的商品SKU';
COMMENT ON COLUMN iap_products.price_usd IS '商品售价(USD)';
COMMENT ON COLUMN iap_products.credits_amount IS '充值到钱包的实际USD金额（扣除渠道抽成后）';
COMMENT ON COLUMN iap_products.display_amount IS '显示给玩家的货币数量（换算后）';
COMMENT ON COLUMN iap_products.platform_product_id IS '平台特定的Product ID（Steam渠道不需要填写）';

-- ============================================
-- 5. Steam交易记录表 (steam_transactions)
-- ============================================

CREATE TABLE IF NOT EXISTS steam_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    game_id uuid NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    steam_order_id bigint NOT NULL UNIQUE,     -- Steam OrderID
    steam_trans_id bigint,                      -- Steam TransID
    steam_id character varying(50) NOT NULL,   -- 玩家SteamID
    user_id character varying(255),             -- 对应的平台用户ID（如果已绑定）

    -- 交易金额
    amount_cents integer NOT NULL,              -- 金额（美分）
    currency character varying(10) NOT NULL,   -- 货币代码

    -- 交易状态
    status character varying(30) NOT NULL DEFAULT 'pending',
    -- pending, authorized, finalized, refunded, partial_refund,
    -- chargedback, refunded_suspected_fraud, refunded_friendly_fraud, failed

    -- 充值信息
    credited_usd numeric(16,8),                 -- 实际充值到玩家钱包的USD
    display_amount numeric(16,2),               -- 显示的货币数量
    owner_wallet_charged_usd numeric(16,8),    -- 从开发者钱包扣除的USD

    -- 时间戳
    initiated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    authorized_at timestamp with time zone,
    finalized_at timestamp with time zone,
    refunded_at timestamp with time zone,

    -- 元数据
    items jsonb,                                -- 购买的物品列表
    error_message text,
    is_sandbox boolean NOT NULL DEFAULT false, -- 是否为沙盒测试交易

    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_steam_txn_game_id ON steam_transactions(game_id);
CREATE INDEX IF NOT EXISTS idx_steam_txn_steam_id ON steam_transactions(steam_id);
CREATE INDEX IF NOT EXISTS idx_steam_txn_user_id ON steam_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_steam_txn_status ON steam_transactions(status);
CREATE INDEX IF NOT EXISTS idx_steam_txn_created_at ON steam_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_steam_txn_finalized_at ON steam_transactions(finalized_at DESC);

-- 更新时间触发器
CREATE OR REPLACE FUNCTION update_steam_transaction_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS trigger_steam_txn_updated_at ON steam_transactions;
CREATE TRIGGER trigger_steam_txn_updated_at
    BEFORE UPDATE ON steam_transactions
    FOR EACH ROW
    EXECUTE FUNCTION update_steam_transaction_timestamp();

-- 表注释
COMMENT ON TABLE steam_transactions IS 'Steam微交易记录表 - 记录所有Steam内购交易';
COMMENT ON COLUMN steam_transactions.steam_order_id IS 'Steam OrderID，全局唯一';
COMMENT ON COLUMN steam_transactions.steam_trans_id IS 'Steam TransID';
COMMENT ON COLUMN steam_transactions.amount_cents IS '交易金额（美分）';
COMMENT ON COLUMN steam_transactions.credited_usd IS '实际充值到玩家渠道钱包的USD金额';
COMMENT ON COLUMN steam_transactions.owner_wallet_charged_usd IS '从游戏所有者钱包扣除的USD金额';
COMMENT ON COLUMN steam_transactions.is_sandbox IS '是否为沙盒测试交易（Developer Token请求）';

-- ============================================
-- 6. 添加外键关联到channel_wallet_transactions
-- ============================================

ALTER TABLE channel_wallet_transactions
ADD CONSTRAINT fk_channel_wallet_txn_steam_txn
FOREIGN KEY (steam_transaction_id) REFERENCES steam_transactions(id) ON DELETE SET NULL;

-- ============================================
-- 验证迁移
-- ============================================

DO $$
BEGIN
    RAISE NOTICE 'Channel wallet system tables created successfully:';
    RAISE NOTICE '  - channel_player_wallets';
    RAISE NOTICE '  - channel_wallet_transactions';
    RAISE NOTICE '  - game_currency_configs';
    RAISE NOTICE '  - iap_products';
    RAISE NOTICE '  - steam_transactions';
END $$;
