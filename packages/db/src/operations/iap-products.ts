/**
 * 内购商品服务模块
 *
 * 管理游戏的内购商品（用于充值玩家钱包的SKU）
 * 每个商品包含：
 * - SKU: 本平台的商品标识
 * - 定价信息: 售价、到账金额、显示数量
 * - 平台Product ID: 各平台商店中的商品ID（Steam不需要）
 */

import { eq, and, desc, asc, sql as drizzleSql, max } from "drizzle-orm"
import { db } from "../drizzle"
import { iap_products } from "../schema/schema"
import * as Sentry from "@sentry/nextjs"
import { getGameCurrencyConfig, usdToDisplayAmountSync, DEFAULT_USD_TO_DISPLAY_RATE } from "./game-currency"
import { getGameById } from "./games"
import { toNumericString, NUMERIC_PRECISION } from "../schema/custom-types"

// 默认转化率常量
const DEFAULT_STANDALONE_RECHARGE_RATE = 1.0   // Standalone游戏100%到账
const DEFAULT_CHANNEL_RECHARGE_RATE = 0.65     // 渠道游戏65%到账

// ============================================
// 类型定义
// ============================================

export interface IapProduct {
  id: string
  game_id: string
  sku: string
  name: string
  description: string | null
  price_usd: number
  recharge_rate: number        // 该商品的充值转化率 (0-1)，支持阶梯优惠
  credits_amount: number       // 充值到钱包的USD金额（= price_usd * recharge_rate）
  display_amount: number       // 显示给玩家的数量（换算后）
  platform_product_id: string | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface CreateIapProductInput {
  sku: string
  name: string
  description?: string
  price_usd: number
  recharge_rate?: number       // 可选，不提供则使用默认值（standalone=1.0, 其他=0.65）
  credits_amount?: number      // 可选，不提供则自动计算
  display_amount?: number      // 可选，不提供则自动计算
  platform_product_id?: string
  is_active?: boolean
  sort_order?: number
}

export interface UpdateIapProductInput {
  sku?: string
  name?: string
  description?: string | null
  price_usd?: number
  recharge_rate?: number       // 可选，更新转化率并重算amounts
  credits_amount?: number
  display_amount?: number
  platform_product_id?: string | null
  is_active?: boolean
  sort_order?: number
}

// SKU格式验证正则：小写字母、数字、下划线、点
const SKU_REGEX = /^[a-z0-9_.]+$/

// ============================================
// 核心功能函数
// ============================================

/**
 * 获取游戏的所有内购商品
 */
export async function getIapProducts(
  gameId: string,
  options?: {
    activeOnly?: boolean
    limit?: number
    offset?: number
  }
): Promise<IapProduct[]> {
  const { activeOnly = false, limit = 100, offset = 0 } = options || {}

  try {
    let query = db
      .select()
      .from(iap_products)
      .where(eq(iap_products.game_id, gameId))
      .orderBy(asc(iap_products.sort_order), asc(iap_products.created_at))
      .limit(limit)
      .offset(offset)

    if (activeOnly) {
      query = db
        .select()
        .from(iap_products)
        .where(and(eq(iap_products.game_id, gameId), eq(iap_products.is_active, true)))
        .orderBy(asc(iap_products.sort_order), asc(iap_products.created_at))
        .limit(limit)
        .offset(offset)
    }

    const products = await query

    return products.map(parseIapProduct)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'getIapProducts' },
      extra: { gameId, activeOnly }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to get IAP products: ${message}`)
  }
}

/**
 * 获取单个内购商品
 */
export async function getIapProduct(productId: string): Promise<IapProduct | null> {
  try {
    const products = await db
      .select()
      .from(iap_products)
      .where(eq(iap_products.id, productId))
      .limit(1)

    if (products.length === 0) {
      return null
    }

    return parseIapProduct(products[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'getIapProduct' },
      extra: { productId }
    })
    const message = error instanceof Error ? error.message : "Unknown error"
    throw new Error(`Failed to get IAP product: ${message}`)
  }
}

/**
 * 通过SKU获取内购商品
 */
export async function getIapProductBySku(gameId: string, sku: string): Promise<IapProduct | null> {
  try {
    const products = await db
      .select()
      .from(iap_products)
      .where(and(eq(iap_products.game_id, gameId), eq(iap_products.sku, sku)))
      .limit(1)

    if (products.length === 0) {
      return null
    }

    return parseIapProduct(products[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'getIapProductBySku' },
      extra: { gameId, sku }
    })
    throw new Error('Failed to get IAP product by SKU')
  }
}

/**
 * 获取下一个排序值（当前最大值 + 1）
 */
export async function getNextSortOrder(gameId: string): Promise<number> {
  try {
    const result = await db
      .select({ maxOrder: max(iap_products.sort_order) })
      .from(iap_products)
      .where(eq(iap_products.game_id, gameId))

    const maxOrder = result[0]?.maxOrder
    return maxOrder !== null ? Number(maxOrder) + 1 : 0
  } catch (error) {
    console.error('Failed to get next sort order:', error)
    return 0
  }
}

/**
 * 创建内购商品
 */
export async function createIapProduct(gameId: string, input: CreateIapProductInput): Promise<IapProduct> {
  // 验证SKU格式
  if (!SKU_REGEX.test(input.sku)) {
    throw new Error('SKU must contain only lowercase letters, numbers, underscores, and dots')
  }

  // 验证价格
  if (input.price_usd <= 0) {
    throw new Error('Price must be positive')
  }

  // 验证转化率范围（如果提供）
  if (input.recharge_rate !== undefined && (input.recharge_rate < 0 || input.recharge_rate > 1)) {
    throw new Error('Recharge rate must be between 0 and 1')
  }

  try {
    // 检查SKU是否已存在
    const existing = await getIapProductBySku(gameId, input.sku)
    if (existing) {
      throw new Error(`SKU '${input.sku}' already exists for this game`)
    }

    // 获取游戏信息，判断是否为Standalone
    const game = await getGameById(gameId)
    const isStandalone = !game?.channel_type || game.channel_type === 'standalone'

    // 使用商品自己的recharge_rate，如果没提供则使用默认值
    // Standalone=1.0 (100%), 其他渠道=0.65 (65%)
    const rechargeRate = input.recharge_rate ?? (isStandalone ? DEFAULT_STANDALONE_RECHARGE_RATE : DEFAULT_CHANNEL_RECHARGE_RATE)

    // 获取货币配置用于显示汇率
    const currencyConfig = await getGameCurrencyConfig(gameId)

    // 计算到账金额和显示数量（使用per-product的recharge_rate）
    const creditsAmount = input.credits_amount ?? (input.price_usd * rechargeRate)
    const displayAmount = input.display_amount ?? usdToDisplayAmountSync(creditsAmount, currencyConfig)

    // 自动分配排序值（放在列表末尾）
    const sortOrder = input.sort_order ?? await getNextSortOrder(gameId)

    const id = crypto.randomUUID()
    const product = await db
      .insert(iap_products)
      .values({
        id,
        game_id: gameId,
        sku: input.sku,
        name: input.name,
        description: input.description || null,
        price_usd: toNumericString(input.price_usd, NUMERIC_PRECISION.PRICE),
        recharge_rate: toNumericString(rechargeRate, NUMERIC_PRECISION.RATE_5_4),
        credits_amount: toNumericString(creditsAmount, NUMERIC_PRECISION.CURRENCY),
        display_amount: toNumericString(displayAmount, NUMERIC_PRECISION.PRICE),
        platform_product_id: input.platform_product_id || null,
        is_active: input.is_active ?? true,
        sort_order: sortOrder
      })
      .returning()

    console.log(`[IAP-PRODUCTS] Created product ${input.sku} for game ${gameId} with recharge_rate=${rechargeRate}`)
    return parseIapProduct(product[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'createIapProduct' },
      extra: { gameId, input }
    })
    throw error instanceof Error ? error : new Error('Failed to create IAP product')
  }
}

/**
 * 更新内购商品
 */
export async function updateIapProduct(productId: string, input: UpdateIapProductInput): Promise<IapProduct> {
  // 验证SKU格式（如果提供）
  if (input.sku !== undefined && !SKU_REGEX.test(input.sku)) {
    throw new Error('SKU must contain only lowercase letters, numbers, underscores, and dots')
  }

  // 验证价格（如果提供）
  if (input.price_usd !== undefined && input.price_usd <= 0) {
    throw new Error('Price must be positive')
  }

  // 验证转化率范围（如果提供）
  if (input.recharge_rate !== undefined && (input.recharge_rate < 0 || input.recharge_rate > 1)) {
    throw new Error('Recharge rate must be between 0 and 1')
  }

  try {
    const existing = await getIapProduct(productId)
    if (!existing) {
      throw new Error('IAP product not found')
    }

    // 如果更新了SKU，检查是否与其他商品冲突
    if (input.sku !== undefined && input.sku !== existing.sku) {
      const conflict = await getIapProductBySku(existing.game_id, input.sku)
      if (conflict) {
        throw new Error(`SKU '${input.sku}' already exists for this game`)
      }
    }

    // 确定最终的recharge_rate
    const finalRechargeRate = input.recharge_rate ?? existing.recharge_rate

    // 如果价格或转化率更新了，可能需要重新计算其他字段
    let creditsAmount = input.credits_amount
    let displayAmount = input.display_amount

    if ((input.price_usd !== undefined || input.recharge_rate !== undefined) && creditsAmount === undefined) {
      // 价格或转化率变了但未提供credits_amount，使用per-product recharge_rate自动重算
      const finalPrice = input.price_usd ?? existing.price_usd
      creditsAmount = finalPrice * finalRechargeRate
    }

    if ((creditsAmount !== undefined || input.price_usd !== undefined || input.recharge_rate !== undefined) && displayAmount === undefined) {
      // 需要重算display_amount
      const currencyConfig = await getGameCurrencyConfig(existing.game_id)
      const finalCredits = creditsAmount ?? existing.credits_amount
      displayAmount = usdToDisplayAmountSync(finalCredits, currencyConfig)
    }

    // Build update object dynamically
    const updateValues: Record<string, any> = {
      updated_at: drizzleSql`CURRENT_TIMESTAMP`
    }

    if (input.sku !== undefined) updateValues.sku = input.sku
    if (input.name !== undefined) updateValues.name = input.name
    if (input.description !== undefined) updateValues.description = input.description
    if (input.price_usd !== undefined) updateValues.price_usd = toNumericString(input.price_usd, NUMERIC_PRECISION.PRICE)
    if (input.recharge_rate !== undefined) updateValues.recharge_rate = toNumericString(input.recharge_rate, NUMERIC_PRECISION.RATE_5_4)
    if (creditsAmount !== undefined) updateValues.credits_amount = toNumericString(creditsAmount, NUMERIC_PRECISION.CURRENCY)
    if (displayAmount !== undefined) updateValues.display_amount = toNumericString(displayAmount, NUMERIC_PRECISION.PRICE)
    if (input.platform_product_id !== undefined) updateValues.platform_product_id = input.platform_product_id
    if (input.is_active !== undefined) updateValues.is_active = input.is_active
    if (input.sort_order !== undefined) updateValues.sort_order = input.sort_order

    const updated = await db
      .update(iap_products)
      .set(updateValues)
      .where(eq(iap_products.id, productId))
      .returning()

    console.log(`[IAP-PRODUCTS] Updated product ${productId}`)
    return parseIapProduct(updated[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'updateIapProduct' },
      extra: { productId, input }
    })
    throw error instanceof Error ? error : new Error('Failed to update IAP product')
  }
}

/**
 * 删除内购商品
 */
export async function deleteIapProduct(productId: string): Promise<boolean> {
  try {
    const result = await db
      .delete(iap_products)
      .where(eq(iap_products.id, productId))
      .returning({ id: iap_products.id })

    if (result.length > 0) {
      console.log(`[IAP-PRODUCTS] Deleted product ${productId}`)
      return true
    }

    return false
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'deleteIapProduct' },
      extra: { productId }
    })
    throw new Error('Failed to delete IAP product')
  }
}

/**
 * 批量更新商品排序
 */
export async function updateIapProductsOrder(
  gameId: string,
  orderMap: Record<string, number>  // productId -> sort_order
): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      for (const [productId, sortOrder] of Object.entries(orderMap)) {
        await tx
          .update(iap_products)
          .set({
            sort_order: sortOrder,
            updated_at: drizzleSql`CURRENT_TIMESTAMP`
          })
          .where(and(eq(iap_products.id, productId), eq(iap_products.game_id, gameId)))
      }
    })

    console.log(`[IAP-PRODUCTS] Updated sort order for game ${gameId}`)
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'updateIapProductsOrder' },
      extra: { gameId, orderMap }
    })
    throw new Error('Failed to update IAP products order')
  }
}

/**
 * 切换商品激活状态
 */
export async function toggleIapProductActive(productId: string): Promise<IapProduct> {
  try {
    const updated = await db
      .update(iap_products)
      .set({
        is_active: drizzleSql`NOT ${iap_products.is_active}`,
        updated_at: drizzleSql`CURRENT_TIMESTAMP`
      })
      .where(eq(iap_products.id, productId))
      .returning()

    if (!updated || updated.length === 0) {
      throw new Error('IAP product not found')
    }

    console.log(`[IAP-PRODUCTS] Toggled product ${productId} active: ${updated[0].is_active}`)
    return parseIapProduct(updated[0])
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'toggleIapProductActive' },
      extra: { productId }
    })
    throw error instanceof Error ? error : new Error('Failed to toggle IAP product active')
  }
}

/**
 * 重新计算商品的credits_amount和display_amount
 * （当货币配置的usd_to_display_rate变更时使用）
 * 注意：使用每个商品自己的recharge_rate，不再从game_currency_configs获取
 */
export async function recalculateIapProductAmounts(gameId: string): Promise<number> {
  try {
    const currencyConfig = await getGameCurrencyConfig(gameId)
    const products = await getIapProducts(gameId)

    let updatedCount = 0

    await db.transaction(async (tx) => {
      for (const product of products) {
        // 使用per-product的recharge_rate计算credits_amount
        const creditsAmount = product.price_usd * product.recharge_rate
        const displayAmount = usdToDisplayAmountSync(creditsAmount, currencyConfig)

        await tx
          .update(iap_products)
          .set({
            credits_amount: toNumericString(creditsAmount, NUMERIC_PRECISION.CURRENCY),
            display_amount: toNumericString(displayAmount, NUMERIC_PRECISION.PRICE),
            updated_at: drizzleSql`CURRENT_TIMESTAMP`
          })
          .where(eq(iap_products.id, product.id))

        updatedCount++
      }
    })

    console.log(`[IAP-PRODUCTS] Recalculated ${updatedCount} products for game ${gameId}`)
    return updatedCount
  } catch (error) {
    Sentry.captureException(error, {
      tags: { module: 'iap-products', action: 'recalculateIapProductAmounts' },
      extra: { gameId }
    })
    throw new Error('Failed to recalculate IAP product amounts')
  }
}

// ============================================
// 辅助函数
// ============================================

function parseIapProduct(row: Record<string, unknown>): IapProduct {
  return {
    id: String(row.id),
    game_id: String(row.game_id),
    sku: String(row.sku),
    name: String(row.name),
    description: row.description ? String(row.description) : null,
    price_usd: Number(row.price_usd),
    recharge_rate: Number(row.recharge_rate),
    credits_amount: Number(row.credits_amount),
    display_amount: Number(row.display_amount),
    platform_product_id: row.platform_product_id ? String(row.platform_product_id) : null,
    is_active: Boolean(row.is_active),
    sort_order: Number(row.sort_order),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at)
  }
}

/**
 * 验证SKU格式
 */
export function validateSku(sku: string): boolean {
  return SKU_REGEX.test(sku)
}
