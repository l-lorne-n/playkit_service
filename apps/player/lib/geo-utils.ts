/**
 * 地理位置工具函数
 * 用于根据IP地址判断用户所在地区
 */

import { type NextRequest } from "next/server"

/**
 * 从请求中获取用户所在国家代码
 * 使用Vercel提供的x-vercel-ip-country header
 * @param request Next.js请求对象
 * @returns 国家代码（ISO 3166-1 alpha-2），如 "CN", "US", "JP" 等，如果无法获取则返回null
 */
export function getCountryFromRequest(request: NextRequest): string | null {
  // Vercel自动提供的地理位置header
  const country = request.headers.get('x-vercel-ip-country')

  if (country) {
    return country.toUpperCase()
  }

  // 备选方案：Cloudflare header
  const cfCountry = request.headers.get('cf-ipcountry')
  if (cfCountry) {
    return cfCountry.toUpperCase()
  }

  return null
}

/**
 * 判断是否为中国地区
 * @param country 国家代码
 * @returns 是否为中国地区
 */
export function isChinaRegion(country: string | null): boolean {
  if (!country) return false
  return country.toUpperCase() === 'CN'
}

/**
 * 根据国家代码获取应使用的货币类型
 * @param country 国家代码
 * @returns 货币代码 'cny' 或 'usd'
 */
export function getCurrencyByCountry(country: string | null): 'cny' | 'usd' {
  if (isChinaRegion(country)) {
    return 'cny'
  }
  return 'usd'
}

/**
 * 从请求中自动获取货币类型
 * @param request Next.js请求对象
 * @returns 货币代码 'cny' 或 'usd'
 */
export function getCurrencyFromRequest(request: NextRequest): 'cny' | 'usd' {
  const country = getCountryFromRequest(request)
  return getCurrencyByCountry(country)
}

/**
 * 获取货币符号
 * @param currency 货币代码
 * @returns 货币符号
 */
export function getCurrencySymbol(currency: 'cny' | 'usd'): string {
  return currency === 'cny' ? '¥' : '$'
}

/**
 * 获取货币名称
 * @param currency 货币代码
 * @returns 货币名称
 */
export function getCurrencyName(currency: 'cny' | 'usd'): string {
  return currency === 'cny' ? '人民币' : '美元'
}

/**
 * 从请求判断是否为中国地区（便捷函数）
 * @param request Next.js请求对象
 * @returns 是否为中国地区
 */
export function isChineseRegion(request: NextRequest): boolean {
  const country = getCountryFromRequest(request)
  return isChinaRegion(country)
}

/**
 * 判断是否需要显示人民币预估值
 * 中国地区用户需要显示人民币预估值（仅用于余额、价格显示，充值除外）
 * @param request Next.js请求对象
 * @returns 是否显示人民币预估值
 */
export function shouldShowCnyEstimate(request: NextRequest): boolean {
  return isChineseRegion(request)
}
