/**
 * API Date Utilities
 * 
 * 用于确保 API 响应中的日期字段返回 ISO 8601 格式
 * PostgreSQL timestamptz 默认返回 "2026-01-14 12:46:09.586+00" 格式
 * SDK 期望 ISO 8601 格式 "2026-01-14T12:46:09.586Z"
 */

/**
 * 将 PostgreSQL 时间戳字符串转换为 ISO 8601 格式
 * 
 * @example
 * toISO8601("2026-01-14 12:46:09.586+00") // "2026-01-14T12:46:09.586Z"
 * toISO8601("2026-01-14T12:46:09.586Z")   // "2026-01-14T12:46:09.586Z" (已是 ISO 格式)
 * toISO8601(new Date())                    // "2026-01-14T12:46:09.586Z"
 * toISO8601(null)                          // null
 */
export function toISO8601(timestamp: string | Date | null | undefined): string | null {
  if (!timestamp) return null

  // 如果是 Date 对象，直接使用 toISOString
  if (timestamp instanceof Date) {
    return timestamp.toISOString()
  }

  // 如果已经是 ISO 8601 格式（包含 T 和 Z），直接返回
  if (/^\d{4}-\d{2}-\d{2}T.*Z$/.test(timestamp)) {
    return timestamp
  }

  // PostgreSQL timestamptz 格式: "2026-01-14 12:46:09.586+00"
  // 需要转换为: "2026-01-14T12:46:09.586Z"
  
  // 替换空格为 T
  let normalized = timestamp.replace(' ', 'T')

  // 处理时区后缀
  // +00 -> Z
  if (normalized.endsWith('+00')) {
    normalized = normalized.slice(0, -3) + 'Z'
  }
  // +00:00 -> Z
  else if (normalized.endsWith('+00:00')) {
    normalized = normalized.slice(0, -6) + 'Z'
  }
  // 其他 UTC 偏移（如 +08:00），转换为 UTC
  else if (/[+-]\d{2}(:\d{2})?$/.test(normalized)) {
    // 通过 Date 对象转换以确保正确的 UTC 时间
    const date = new Date(normalized)
    if (!isNaN(date.getTime())) {
      return date.toISOString()
    }
  }

  // 如果没有时区信息，假设是 UTC
  if (!/[Z]$/.test(normalized) && !/[+-]\d{2}/.test(normalized)) {
    normalized += 'Z'
  }

  return normalized
}

/**
 * 批量转换对象中的日期字段为 ISO 8601 格式
 * 
 * @example
 * toISO8601Fields(token, ['created_at', 'expires_at'])
 */
export function toISO8601Fields<T extends Record<string, any>>(
  obj: T,
  fields: (keyof T)[]
): T {
  const result = { ...obj }
  for (const field of fields) {
    if (field in result && result[field]) {
      result[field] = toISO8601(result[field]) as T[keyof T]
    }
  }
  return result
}

