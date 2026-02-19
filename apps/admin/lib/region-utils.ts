// 区域相关工具函数
export type Region = 'SG' | 'CN'

export function getCurrentRegion(): Region {
  const region = process.env.NEXT_PUBLIC_REGION || process.env.REGION || 'SG'
  return region as Region
}

export function isCN(): boolean {
  return getCurrentRegion() === 'CN'
}
