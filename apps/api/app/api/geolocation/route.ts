import { NextRequest, NextResponse } from 'next/server'
import { geolocation } from '@vercel/functions'
import { USD_TO_CNY_DISPLAY_RATE } from '@/lib/currency-display'
import { getExchangeRate } from '@playkit/common/exchange-rates'

/**
 * 地区检测API
 * GET /api/geolocation - 获取用户地区信息和货币显示设置
 *
 * 返回:
 * - country: 国家代码 (ISO 3166-1 alpha-2)
 * - isChina: 是否为中国地区
 * - showCnyEstimate: 是否应显示人民币预估值
 * - displayCurrency: 显示货币 (usd)
 * - exchangeRate: USD到CNY的显示汇率（从Redis获取实时汇率，fallback到默认值）
 */
export async function GET(request: NextRequest) {
  try {
    const geo = geolocation(request)
    const isChina = geo.country === 'CN'

    // 获取实时汇率，fallback到默认值
    let exchangeRate: number | null = null
    if (isChina) {
      try {
        const redisCnyRate = await getExchangeRate('CNY')
        exchangeRate = redisCnyRate ?? USD_TO_CNY_DISPLAY_RATE
      } catch {
        exchangeRate = USD_TO_CNY_DISPLAY_RATE
      }
    }

    return NextResponse.json({
      country: geo.country || null,
      city: geo.city || null,
      isChina,
      // 货币显示相关
      showCnyEstimate: isChina,  // 中国用户显示人民币预估值
      displayCurrency: 'usd',    // 底层统一使用USD
      exchangeRate  // 仅中国用户需要汇率
    })
  } catch (error) {
    console.error('Geolocation detection failed:', error)
    return NextResponse.json({
      country: null,
      city: null,
      isChina: false,
      showCnyEstimate: false,
      displayCurrency: 'usd',
      exchangeRate: null
    })
  }
}
