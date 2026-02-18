// 主域名（生产环境）
export const PRIMARY_DOMAIN = 'playkit.ai'

// 线上开发环境域名
export const DEV_DOMAIN = 'lab-dev.playkit.ai'

// 地域性域名
export const CN_DOMAIN = 'cn.playkit.ai'

// 允许的域名（不需要跳转）
const ALLOWED_DOMAINS = [
  PRIMARY_DOMAIN,
  DEV_DOMAIN,
  CN_DOMAIN,
] as const

// 遗留域名列表（需要跳转到主域名）
export const LEGACY_DOMAINS = [
  'playkit.agentlandlab.com',
  'developerworks.agentlandlab.com',
  'internal.agentlandlab.com',
] as const

// 本地开发域名（不需要跳转）
const LOCAL_HOSTS = [
  'localhost',
  '127.0.0.1',
] as const

// 判断是否为本地开发环境
export function isLocalDevelopment(host: string): boolean {
  return LOCAL_HOSTS.some(local => host.startsWith(local))
}

// 判断是否为遗留域名
export function isLegacyDomain(host: string): boolean {
  return LEGACY_DOMAINS.some(legacy => host === legacy || host.endsWith(`.${legacy}`))
}

// 判断是否为允许的域名（不需要跳转）
export function isAllowedDomain(host: string): boolean {
  return ALLOWED_DOMAINS.some(domain => host === domain || host.endsWith(`.${domain}`))
}

// 判断是否为 API 路由（不需要跳转）
export function isApiRoute(pathname: string): boolean {
  return pathname.startsWith('/api') || pathname.startsWith('/ai')
}

// 判断是否需要进行域名跳转
export function shouldRedirectDomain(host: string, pathname: string): boolean {
  // 本地开发环境不跳转
  if (isLocalDevelopment(host)) {
    return false
  }
  // 允许的域名不跳转（主域名、线上开发环境）
  if (isAllowedDomain(host)) {
    return false
  }
  // API 路由不跳转
  if (isApiRoute(pathname)) {
    return false
  }
  // 遗留域名需要跳转
  return isLegacyDomain(host)
}
