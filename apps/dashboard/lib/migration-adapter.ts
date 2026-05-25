/**
 * 迁移适配器 - 自动检测并切换新旧字段
 *
 * 🔍 搜索标记: MIGRATION_ADAPTER
 * 📌 用途: 迁移完成后可通过搜索此标记批量删除
 */

import { db } from '@playkit/db'
import { sql } from '@playkit/db/orm'

// Query result types
interface ColumnRow extends Record<string, unknown> {
  column_name: string
}

interface UsdDataCheckRow extends Record<string, unknown> {
  has_usd_data: boolean
}

interface TableExistsRow extends Record<string, unknown> {
  exists: boolean
}

interface WalletDataCheckRow extends Record<string, unknown> {
  has_wallets: boolean
}

// 缓存检测结果，避免重复查询
const migrationStatusCache = new Map<string, boolean>()

/**
 * 检测 USD 价格字段是否可用
 *
 * Stage 5: `platform_model_templates` no longer carries pricing columns.
 * USD pricing now lives in the code-defined catalog (always available);
 * this helper is kept for callsite compatibility but always returns true.
 */
export async function detectUsdFieldsAvailable(): Promise<boolean> {
  return true
}

/**
 * 检测统一钱包是否可用
 */
export async function detectUnifiedWalletAvailable(): Promise<boolean> {
  const cacheKey = 'unified_wallet_available'

  if (migrationStatusCache.has(cacheKey)) {
    return migrationStatusCache.get(cacheKey)!
  }

  try {
    // 检查 unified_wallet 表是否存在且有数据
    const tableExists = await db.execute<TableExistsRow>(sql`
      SELECT EXISTS(
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'unified_wallet'
      ) as exists
    `)

    if (!tableExists.rows[0]?.exists) {
      migrationStatusCache.set(cacheKey, false)
      return false
    }

    // 检查是否有实际钱包记录
    const hasData = await db.execute<WalletDataCheckRow>(sql`
      SELECT EXISTS(
        SELECT 1 FROM unified_wallet LIMIT 1
      ) as has_wallets
    `)

    const isAvailable = hasData.rows[0]?.has_wallets === true
    migrationStatusCache.set(cacheKey, isAvailable)

    console.log(`[MIGRATION_ADAPTER] Unified wallet available: ${isAvailable}`)
    return isAvailable

  } catch (error) {
    console.error('[MIGRATION_ADAPTER] Error detecting unified wallet:', error)
    migrationStatusCache.set(cacheKey, false)
    return false
  }
}

/**
 * 清除检测缓存（迁移执行后调用）
 */
export function clearMigrationCache(): void {
  migrationStatusCache.clear()
  console.log('[MIGRATION_ADAPTER] Cache cleared')
}
