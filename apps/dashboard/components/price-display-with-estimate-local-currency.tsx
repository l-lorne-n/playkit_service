/**
 * 统一价格显示组件
 *
 * 显示USD价格，并根据用户地区显示本地货币预估值
 * - 默认显示美元 ($)
 * - 中国用户显示人民币预估 (¥)
 * - 其他地区用户显示美元
 * - 支持 CNY 输入自动转换为 USD
 *
 * @example
 * <PriceDisplay amount={1.5} decimals={4} />
 * // 中国用户看到: $1.5000 (约¥10.5000)
 * // 其他用户看到: $1.5000
 *
 * @example
 * <PriceDisplay amount={10.5} currency="CNY" decimals={4} />
 * // 自动转换 CNY 为 USD (10.5 * 0.142857 = 1.5)
 */

"use client"

import { useTranslations } from "next-intl"

import { useRegion } from "@/hooks/use-region"
import { cn } from "@/lib/utils"

// 汇率常量
const CNY_TO_USD_RATE = 1 / 7  // ≈0.142857

interface PriceDisplayProps {
  /** 金额 */
  amount: number

  /** 货币类型，默认 USD。如果是 CNY 会自动转换为 USD */
  currency?: 'USD' | 'CNY'

  /** 小数位数，默认 4 */
  decimals?: number

  /** USD 部分的自定义样式 */
  usdClassName?: string

  /** CNY 估值部分的自定义样式 */
  estimateClassName?: string

  /** 是否显示货币符号，默认 true */
  showCurrencySymbol?: boolean

  /** 自定义前缀 (如 "/M tokens") */
  suffix?: string

  /** 是否在一行显示，默认 true。设为 false 时估值会换行 */
  inline?: boolean
}

export function PriceDisplay({
  amount,
  currency = 'USD',
  decimals = 4,
  usdClassName,
  estimateClassName,
  showCurrencySymbol = true,
  suffix,
  inline = true,
}: PriceDisplayProps) {
  const { showCnyEstimate, exchangeRate } = useRegion()
  const t = useTranslations("dashboard.common.priceEstimate")

  // 如果输入是 CNY，转换为 USD
  const usdAmount = currency === 'CNY' ? amount * CNY_TO_USD_RATE : amount

  const usdStr = showCurrencySymbol
    ? `$${usdAmount.toFixed(decimals)}`
    : usdAmount.toFixed(decimals)

  const fullUsdStr = suffix ? `${usdStr}${suffix}` : usdStr

  // 如果不需要显示CNY估值，直接返回USD
  if (!showCnyEstimate || !exchangeRate) {
    return <span className={usdClassName}>{fullUsdStr}</span>
  }

  // 计算CNY估值（基于 USD 金额）
  const cnyAmount = usdAmount * exchangeRate
  const cnyStr = t("approxCny", { amount: cnyAmount.toFixed(decimals) })
  const fullCnyStr = suffix ? `${cnyStr}${suffix}` : cnyStr

  // 根据 inline 属性决定布局
  if (inline) {
    return (
      <span className={usdClassName}>
        {fullUsdStr}{" "}
        <span className={cn("text-muted-foreground text-xs", estimateClassName)}>
          ({fullCnyStr})
        </span>
      </span>
    )
  }

  return (
    <span className="flex flex-col">
      <span className={usdClassName}>{fullUsdStr}</span>
      <span className={cn("text-muted-foreground text-xs", estimateClassName)}>
        {fullCnyStr}
      </span>
    </span>
  )
}

/**
 * Hook 版本的价格格式化函数
 * 用于需要在模板字符串中使用的场景
 *
 * @example
 * const formatPrice = usePriceFormatter()
 * return <div>{formatPrice(1.5, 4)} per call</div>
 *
 * @example
 * const formatPrice = usePriceFormatter()
 * return <div>{formatPrice(10.5, 4, 'CNY')} per call</div>
 * // 自动转换 CNY 为 USD
 */
export function usePriceFormatter() {
  const { showCnyEstimate, exchangeRate } = useRegion()
  const t = useTranslations("dashboard.common.priceEstimate")

  return (amount: number, decimals: number = 4, currency: 'USD' | 'CNY' = 'USD'): string => {
    // 如果输入是 CNY，转换为 USD
    const usdAmount = currency === 'CNY' ? amount * CNY_TO_USD_RATE : amount

    const usdStr = `$${usdAmount.toFixed(decimals)}`
    if (showCnyEstimate && exchangeRate) {
      const cnyAmount = usdAmount * exchangeRate
      return `${usdStr} (${t("approxCny", { amount: cnyAmount.toFixed(decimals) })})`
    }
    return usdStr
  }
}
