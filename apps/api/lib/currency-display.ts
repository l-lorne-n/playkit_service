/**
 * 货币显示工具
 *
 * 用于在前端和API响应中格式化货币显示
 *
 * ## 设计原则
 * - 底层使用USD计价
 * - 中国IP用户显示人民币预估值（仅用于显示，充值除外）
 * - API金额使用字符串传输，避免JS精度问题
 *
 * ## 精度显示规则
 *
 * Pricing/balance columns are NUMERIC(10,8) or NUMERIC(16,8) — eight decimal
 * places is the schema's smallest representable unit. The formatter shows
 * every stored digit, trims trailing zeros, and pads to at least two
 * decimals so plain dollar amounts still read as currency:
 *
 *   10         -> $10.00
 *   10.5       -> $10.50
 *   0.003      -> $0.003
 *   0.00142857 -> $0.00142857
 *   0.07142857 -> $0.07142857   (NOT truncated to $0.07)
 *   0.00000001 -> $0.00000001   (schema minimum)
 *
 * Pass `{ decimals: 2 }` explicitly when you have a UX reason to force a
 * fixed scale (recharge amounts, alert thresholds, daily roll-up summaries).
 */

// ============================================
// 汇率常量
// ============================================

/** USD到CNY显示汇率（仅用于前端显示预估值） */
export const USD_TO_CNY_DISPLAY_RATE = 7.0

/** CNY到USD汇率（仅供参考，实际由Stripe处理） */
export const CNY_TO_USD_RATE = 1 / 7  // ≈0.142857

// ============================================
// 类型定义
// ============================================

export type Currency = 'usd' | 'cny'

export interface FormatOptions {
  /** 是否显示人民币预估值 */
  showCnyEstimate?: boolean
  /** 是否显示正负号 */
  showSign?: boolean
  /** 强制指定小数位数（覆盖智能格式化） */
  decimals?: number
  /** 是否紧凑显示（不带空格） */
  compact?: boolean
}

export interface ModelPriceDisplay {
  /** USD价格字符串 */
  usd: string
  /** 人民币预估值（如果需要） */
  cny?: string
  /** 组合显示文本 */
  display: string
}

// ============================================
// 核心格式化函数
// ============================================

/**
 * 智能格式化USD金额显示
 * 根据金额大小自动调整小数位数
 */
/** Render a positive number as USD respecting the catalog's NUMERIC(_,8) precision. */
function formatPositiveUsd(abs: number, decimals: number | undefined): string {
  if (decimals !== undefined) return `$${abs.toFixed(decimals)}`
  if (abs === 0) return "$0.00"
  // toFixed(8) -> "10.50000000" / "0.00142857" / "0.07142857"
  // First regex strips trailing zeros while keeping the decimal point's first
  // digit. Second regex drops a now-dangling dot for whole numbers.
  const trimmed = abs
    .toFixed(8)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "")
  if (!trimmed.includes(".")) return `$${trimmed}.00`
  const fracLen = trimmed.split(".")[1].length
  return fracLen === 1 ? `$${trimmed}0` : `$${trimmed}`
}

export function formatUsdAmount(amount: number, options: FormatOptions = {}): string {
  const { showCnyEstimate = false, showSign = false, decimals, compact = false } = options

  const absAmount = Math.abs(amount)
  const sign = showSign ? (amount >= 0 ? '+' : '-') : (amount < 0 ? '-' : '')
  const usdStr = `${sign}${formatPositiveUsd(absAmount, decimals)}`

  if (showCnyEstimate) {
    const cnyAmount = absAmount * USD_TO_CNY_DISPLAY_RATE
    const cnyStr = `约¥${cnyAmount.toFixed(2)}`
    return compact ? `${usdStr}(${cnyStr})` : `${usdStr} (${cnyStr})`
  }

  return usdStr
}

/**
 * 格式化余额显示
 */
export function formatBalance(balanceUsd: number, showCnyEstimate: boolean = false): string {
  return formatUsdAmount(balanceUsd, { showCnyEstimate })
}

/**
 * 格式化交易金额显示（带正负号）
 */
export function formatTransactionAmount(
  amountUsd: number,
  showCnyEstimate: boolean = false
): string {
  return formatUsdAmount(amountUsd, { showSign: true, showCnyEstimate })
}

/**
 * 格式化模型价格（每百万Token）
 */
export function formatModelPrice(
  usdPerMtok: number,
  showCnyEstimate: boolean = false
): ModelPriceDisplay {
  const usd = `${formatUsdAmount(usdPerMtok)}/MTok`
  const cny = showCnyEstimate
    ? `约¥${(usdPerMtok * USD_TO_CNY_DISPLAY_RATE).toFixed(2)}/MTok`
    : undefined

  return {
    usd,
    cny,
    display: cny ? `${usd} (${cny})` : usd
  }
}

/**
 * 格式化每次调用价格
 */
export function formatCallPrice(
  usdPerCall: number,
  showCnyEstimate: boolean = false
): ModelPriceDisplay {
  const usd = `${formatUsdAmount(usdPerCall)}/call`
  const cny = showCnyEstimate
    ? `约¥${(usdPerCall * USD_TO_CNY_DISPLAY_RATE).toFixed(2)}/call`
    : undefined

  return {
    usd,
    cny,
    display: cny ? `${usd} (${cny})` : usd
  }
}

// ============================================
// 人民币预估转换
// ============================================

/**
 * 将USD金额转换为人民币预估值
 */
export function usdToCnyEstimate(usdAmount: number): number {
  return usdAmount * USD_TO_CNY_DISPLAY_RATE
}

/**
 * 格式化人民币预估值
 */
export function formatCnyEstimate(usdAmount: number): string {
  const cny = usdToCnyEstimate(usdAmount)
  return `约¥${cny.toFixed(2)}`
}

// ============================================
// 充值套餐相关
// ============================================

export interface RechargePackage {
  id: string
  amountUsd: number
  priceInCents: number
  displayName: string
  description?: string
  popular?: boolean
}

/** USD充值套餐 */
export const USD_RECHARGE_PACKAGES: RechargePackage[] = [
  { id: 'usd_5', amountUsd: 5, priceInCents: 500, displayName: '$5' },
  { id: 'usd_10', amountUsd: 10, priceInCents: 1000, displayName: '$10', popular: true },
  { id: 'usd_25', amountUsd: 25, priceInCents: 2500, displayName: '$25' },
  { id: 'usd_50', amountUsd: 50, priceInCents: 5000, displayName: '$50' },
  { id: 'usd_100', amountUsd: 100, priceInCents: 10000, displayName: '$100' },
]

/** 充值金额限制 */
export const RECHARGE_LIMITS = {
  minUsd: 1,
  maxUsd: 1000,
}

/**
 * 验证充值金额
 */
export function validateRechargeAmount(amountUsd: number): { valid: boolean; error?: string } {
  if (isNaN(amountUsd) || amountUsd <= 0) {
    return { valid: false, error: 'Invalid amount' }
  }
  if (amountUsd < RECHARGE_LIMITS.minUsd) {
    return { valid: false, error: `Minimum recharge amount is $${RECHARGE_LIMITS.minUsd}` }
  }
  if (amountUsd > RECHARGE_LIMITS.maxUsd) {
    return { valid: false, error: `Maximum recharge amount is $${RECHARGE_LIMITS.maxUsd}` }
  }
  return { valid: true }
}

/**
 * 获取套餐信息
 */
export function getRechargePackage(packageId: string): RechargePackage | undefined {
  return USD_RECHARGE_PACKAGES.find(p => p.id === packageId)
}

// ============================================
// 字符串解析（API响应处理）
// ============================================

/**
 * 安全解析金额字符串为数字
 * 用于处理API返回的字符串金额
 */
export function parseAmount(amountStr: string | number): number {
  if (typeof amountStr === 'number') {
    return amountStr
  }
  const parsed = parseFloat(amountStr)
  return isNaN(parsed) ? 0 : parsed
}

// ============================================
// 消费费用计算显示
// ============================================

export interface ConsumptionBreakdown {
  promptTokens: number
  completionTokens: number
  inputCostUsd: number
  outputCostUsd: number
  totalCostUsd: number
}

/**
 * 格式化消费明细
 */
export function formatConsumptionBreakdown(
  breakdown: ConsumptionBreakdown,
  showCnyEstimate: boolean = false
): string {
  const { promptTokens, completionTokens, inputCostUsd, outputCostUsd, totalCostUsd } = breakdown

  const inputStr = `Input: ${promptTokens} tokens (${formatUsdAmount(inputCostUsd)})`
  const outputStr = `Output: ${completionTokens} tokens (${formatUsdAmount(outputCostUsd)})`
  const totalStr = `Total: ${formatUsdAmount(totalCostUsd, { showCnyEstimate })}`

  return `${inputStr}\n${outputStr}\n${totalStr}`
}

// ============================================
// 导出常用格式化函数别名
// ============================================

export const formatUsd = formatUsdAmount
export const formatCny = formatCnyEstimate
