/**
 * UUID 验证工具函数
 */

/**
 * 验证字符串是否为有效的 UUID 格式
 * @param value - 要验证的字符串
 * @returns 是否为有效的 UUID
 */
export function isValidUUID(value: string): boolean {
  if (!value || typeof value !== 'string') {
    return false
  }

  // UUID v4 格式正则：xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
  // 其中 y 是 8, 9, a, 或 b
  const uuidV4Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

  // 通用 UUID 格式（允许所有版本）
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

  return uuidRegex.test(value)
}

/**
 * 检查字符串是否看起来像开发者令牌（以 dev- 开头）
 * @param value - 要检查的字符串
 * @returns 是否看起来像开发者令牌
 */
export function looksLikeDeveloperToken(value: string): boolean {
  return typeof value === 'string' && value.startsWith('dev-')
}
