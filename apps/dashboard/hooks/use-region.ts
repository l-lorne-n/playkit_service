/**
 * 地区检测Hook
 *
 * 用于在前端检测用户地区并决定是否显示人民币预估值
 *
 * 使用方式:
 * ```tsx
 * const { isChina, showCnyEstimate, exchangeRate, loading } = useRegion()
 *
 * // 显示金额
 * {showCnyEstimate
 *   ? `$${balance.toFixed(2)} (约¥${(balance * exchangeRate).toFixed(2)})`
 *   : `$${balance.toFixed(2)}`
 * }
 * ```
 */

import { useState, useEffect } from 'react'

// 默认汇率（与后端保持一致）
const DEFAULT_EXCHANGE_RATE = 7.0

export interface RegionInfo {
  /** 国家代码 (ISO 3166-1 alpha-2) */
  country: string | null
  /** 城市 */
  city: string | null
  /** 是否为中国地区 */
  isChina: boolean
  /** 是否应显示人民币预估值 */
  showCnyEstimate: boolean
  /** 显示货币 (始终为 'usd') */
  displayCurrency: 'usd'
  /** USD到CNY汇率（仅中国用户有值） */
  exchangeRate: number | null
  /** 是否正在加载 */
  loading: boolean
  /** 错误信息 */
  error: string | null
}

/**
 * 地区检测Hook
 *
 * 自动调用 /api/geolocation 检测用户地区
 * 用于决定是否显示人民币预估值
 */
export function useRegion(): RegionInfo {
  const [region, setRegion] = useState<RegionInfo>({
    country: null,
    city: null,
    isChina: false,
    showCnyEstimate: false,
    displayCurrency: 'usd',
    exchangeRate: null,
    loading: true,
    error: null
  })

  useEffect(() => {
    let cancelled = false

    async function detectRegion() {
      try {
        const response = await fetch('/api/geolocation')

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        const data = await response.json()

        if (!cancelled) {
          setRegion({
            country: data.country || null,
            city: data.city || null,
            isChina: data.isChina || false,
            showCnyEstimate: data.showCnyEstimate || false,
            displayCurrency: 'usd',
            exchangeRate: data.exchangeRate || null,
            loading: false,
            error: null
          })
        }
      } catch (error) {
        console.error('Failed to detect region:', error)

        if (!cancelled) {
          setRegion(prev => ({
            ...prev,
            loading: false,
            error: error instanceof Error ? error.message : 'Unknown error'
          }))
        }
      }
    }

    detectRegion()

    return () => {
      cancelled = true
    }
  }, [])

  return region
}

/**
 * 格式化金额显示（基于地区）
 */
export function formatAmountWithRegion(
  amountUsd: number,
  showCnyEstimate: boolean,
  exchangeRate: number | null
): string {
  const usdStr = `$${amountUsd.toFixed(2)}`

  if (showCnyEstimate && exchangeRate) {
    const cnyAmount = amountUsd * exchangeRate
    return `${usdStr} (约¥${cnyAmount.toFixed(2)})`
  }

  return usdStr
}

/**
 * 智能格式化金额（根据金额大小调整小数位数）
 */
export function formatAmountSmart(
  amountUsd: number,
  showCnyEstimate: boolean,
  exchangeRate: number | null
): string {
  const absAmount = Math.abs(amountUsd)
  let decimals: number

  if (absAmount >= 1) {
    decimals = 2
  } else if (absAmount >= 0.01) {
    decimals = 4
  } else if (absAmount >= 0.0001) {
    decimals = 6
  } else {
    decimals = 8
  }

  const sign = amountUsd < 0 ? '-' : ''
  const usdStr = `${sign}$${absAmount.toFixed(decimals)}`

  if (showCnyEstimate && exchangeRate) {
    const cnyAmount = absAmount * exchangeRate
    return `${usdStr} (约¥${cnyAmount.toFixed(2)})`
  }

  return usdStr
}

/**
 * 格式化交易金额（带正负号）
 */
export function formatTransactionWithRegion(
  amountUsd: number,
  showCnyEstimate: boolean,
  exchangeRate: number | null
): string {
  const sign = amountUsd >= 0 ? '+' : ''
  return `${sign}${formatAmountSmart(amountUsd, showCnyEstimate, exchangeRate)}`
}

export default useRegion
