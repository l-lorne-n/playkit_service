-- 036-game-bonus-system.sql
-- 游戏赠金系统重构
-- 将硬编码的赠金机制改为可配置的、按游戏独立设置的系统
-- 为standalone渠道引入"专属余额"概念

-- ============================================
-- 1. 修改 game_currency_configs 表，添加赠金配置
-- ============================================

ALTER TABLE game_currency_configs
ADD COLUMN IF NOT EXISTS welcome_bonus_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS welcome_bonus_usd NUMERIC(16,8) DEFAULT 0,
ADD COLUMN IF NOT EXISTS daily_bonus_enabled BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS daily_bonus_usd NUMERIC(16,8) DEFAULT 0;

COMMENT ON COLUMN game_currency_configs.welcome_bonus_enabled IS '是否启用首次登录赠金';
COMMENT ON COLUMN game_currency_configs.welcome_bonus_usd IS '首次登录赠金金额（USD）';
COMMENT ON COLUMN game_currency_configs.daily_bonus_enabled IS '是否启用每日登录赠金';
COMMENT ON COLUMN game_currency_configs.daily_bonus_usd IS '每日登录赠金金额（USD）';

-- ============================================
-- 2. 创建 player_game_bonuses 表（追踪玩家在每个游戏的赠金状态）
-- ============================================

CREATE TABLE IF NOT EXISTS player_game_bonuses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id VARCHAR(255) NOT NULL,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,

  -- 首次赠金
  welcome_bonus_granted_at TIMESTAMPTZ,
  welcome_bonus_usd NUMERIC(16,8),

  -- 每日赠金追踪
  last_daily_bonus_at DATE,
  daily_bonus_usd NUMERIC(16,8),

  -- 钱包类型（用于记录）
  wallet_type VARCHAR(20) NOT NULL,  -- 'unified' | 'channel'

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_player_game_bonuses_user ON player_game_bonuses(user_id);
CREATE INDEX IF NOT EXISTS idx_player_game_bonuses_game ON player_game_bonuses(game_id);
CREATE INDEX IF NOT EXISTS idx_player_game_bonuses_daily ON player_game_bonuses(last_daily_bonus_at);

COMMENT ON TABLE player_game_bonuses IS '追踪玩家在每个游戏的赠金发放状态';

-- ============================================
-- 3. 创建 unified_wallet_exclusive_balances 表（仅standalone渠道）
-- ============================================

-- 追踪unified_wallet中每个游戏的专属余额
-- 专属余额：来自开发者配置的赠金（首次 + 每日），仅能用于该特定游戏
-- 通用余额 = unified_wallet.balance_usd - SUM(所有专属余额)
CREATE TABLE IF NOT EXISTS unified_wallet_exclusive_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES unified_wallet(id) ON DELETE CASCADE,
  game_id UUID NOT NULL REFERENCES games(id) ON DELETE CASCADE,

  balance_usd NUMERIC(16,8) DEFAULT 0,  -- 该游戏的专属余额

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(wallet_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_exclusive_balances_wallet ON unified_wallet_exclusive_balances(wallet_id);
CREATE INDEX IF NOT EXISTS idx_exclusive_balances_game ON unified_wallet_exclusive_balances(game_id);

COMMENT ON TABLE unified_wallet_exclusive_balances IS 'unified_wallet中每个游戏的专属余额（仅standalone渠道）';
COMMENT ON COLUMN unified_wallet_exclusive_balances.balance_usd IS '该游戏的专属余额，来自开发者配置的赠金';

-- ============================================
-- 4. 添加 unified_transactions 的 exclusive 标记
-- ============================================

ALTER TABLE unified_transactions
ADD COLUMN IF NOT EXISTS exclusive_game_id UUID REFERENCES games(id),
ADD COLUMN IF NOT EXISTS exclusive_charged_usd NUMERIC(16,8),
ADD COLUMN IF NOT EXISTS general_charged_usd NUMERIC(16,8);

COMMENT ON COLUMN unified_transactions.exclusive_game_id IS '如果是专属余额相关交易，记录对应游戏ID';
COMMENT ON COLUMN unified_transactions.exclusive_charged_usd IS '从专属余额扣除的金额';
COMMENT ON COLUMN unified_transactions.general_charged_usd IS '从通用余额扣除的金额';

-- ============================================
-- 5. 更新触发器（自动更新 updated_at）
-- ============================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- player_game_bonuses 的更新触发器
DROP TRIGGER IF EXISTS update_player_game_bonuses_updated_at ON player_game_bonuses;
CREATE TRIGGER update_player_game_bonuses_updated_at
  BEFORE UPDATE ON player_game_bonuses
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- unified_wallet_exclusive_balances 的更新触发器
DROP TRIGGER IF EXISTS update_exclusive_balances_updated_at ON unified_wallet_exclusive_balances;
CREATE TRIGGER update_exclusive_balances_updated_at
  BEFORE UPDATE ON unified_wallet_exclusive_balances
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- 验证迁移
-- ============================================

DO $$
BEGIN
  -- 检查 game_currency_configs 新列
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'game_currency_configs' AND column_name = 'welcome_bonus_enabled'
  ) THEN
    RAISE EXCEPTION 'Migration failed: welcome_bonus_enabled column not found';
  END IF;

  -- 检查 player_game_bonuses 表
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_name = 'player_game_bonuses'
  ) THEN
    RAISE EXCEPTION 'Migration failed: player_game_bonuses table not created';
  END IF;

  -- 检查 unified_wallet_exclusive_balances 表
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_name = 'unified_wallet_exclusive_balances'
  ) THEN
    RAISE EXCEPTION 'Migration failed: unified_wallet_exclusive_balances table not created';
  END IF;

  RAISE NOTICE 'Migration 036-game-bonus-system completed successfully';
END;
$$;
