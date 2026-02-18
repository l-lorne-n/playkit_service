// 区域相关工具函数
export type Region = 'OVERSEA' | 'DOMESTIC' | 'LOCAL'

export function getCurrentRegion(): Region {
  const region = process.env.NEXT_PUBLIC_REGION || process.env.REGION || 'LOCAL'
  return region as Region
}

export function isOversea(): boolean {
  return getCurrentRegion() === 'OVERSEA'
}

export function isDomestic(): boolean {
  return getCurrentRegion() === 'DOMESTIC'
}

// 检查provider是否在当前区域可用
export function isProviderAvailableInCurrentRegion(regionLock: string | null): boolean {
  const currentRegion = getCurrentRegion()
  
  // regionLock为null的provider在所有区域都可用
  if (regionLock === null) {
    return true
  }
  
  // LOCAL环境下所有provider都可用
  if (currentRegion === 'LOCAL') {
    return true
  }
  
  // 检查区域锁定
  if (regionLock === 'oversea') {
    return isOversea()
  }
  
  if (regionLock === 'domestic') {
    return isDomestic()
  }
  
  return true
}