/**
 * Date formatting utilities with proper UTC/timezone handling
 *
 * The database stores timestamps without timezone information (e.g., "2025-01-07 08:00:00").
 * PostgreSQL stores these in UTC, but when returned as strings, JavaScript's Date parser
 * may interpret them as local time. This utility ensures proper UTC parsing and local display.
 */

/**
 * Parse a database timestamp string and return a proper Date object
 * Handles both ISO format (with Z) and PostgreSQL format (without Z)
 *
 * @param timestamp - The timestamp string/number from the database
 * @returns A Date object representing the UTC time
 */
export function parseDbTimestamp(timestamp: string | number | Date | null | undefined): Date | null {
  if (!timestamp) return null

  if (timestamp instanceof Date) return timestamp

  // Handle numeric timestamps (Unix timestamp in milliseconds)
  if (typeof timestamp === 'number') {
    return new Date(timestamp)
  }

  // If the timestamp already has timezone info (ends with Z or +/-offset), parse directly
  // Supports both full format (+00:00) and short format (+00) from PostgreSQL
  if (/Z$|[+-]\d{2}(:\d{2})?$/.test(timestamp)) {
    return new Date(timestamp)
  }

  // PostgreSQL returns timestamps without timezone as "YYYY-MM-DD HH:MM:SS" or "YYYY-MM-DDTHH:MM:SS"
  // These are stored in UTC, so we need to append 'Z' to indicate UTC
  const normalizedTimestamp = timestamp.replace(' ', 'T')
  return new Date(normalizedTimestamp + 'Z')
}

/**
 * Format a database timestamp for display with proper timezone conversion
 *
 * @param timestamp - The timestamp string from the database
 * @param locale - The locale to use for formatting (e.g., 'zh-CN', 'en-US')
 * @param options - Intl.DateTimeFormat options
 * @returns Formatted date string in user's local timezone
 */
export function formatDbTimestamp(
  timestamp: string | number | Date | null | undefined,
  locale: string = 'zh-CN',
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseDbTimestamp(timestamp)
  if (!date || isNaN(date.getTime())) return '-'

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }

  return date.toLocaleString(locale, options ?? defaultOptions)
}

/**
 * Format a database timestamp for display (date only, no time)
 *
 * @param timestamp - The timestamp string from the database
 * @param locale - The locale to use for formatting
 * @param options - Intl.DateTimeFormat options
 * @returns Formatted date string in user's local timezone
 */
export function formatDbDate(
  timestamp: string | number | Date | null | undefined,
  locale: string = 'zh-CN',
  options?: Intl.DateTimeFormatOptions
): string {
  const date = parseDbTimestamp(timestamp)
  if (!date || isNaN(date.getTime())) return '-'

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }

  return date.toLocaleDateString(locale, options ?? defaultOptions)
}

/**
 * Format a timestamp as relative time (e.g., "3分钟前", "2小时前")
 *
 * @param timestamp - The timestamp string from the database
 * @param locale - The locale for relative time labels
 * @returns Relative time string
 */
export function formatRelativeTime(
  timestamp: string | number | Date | null | undefined,
  locale: string = 'zh-CN'
): string {
  const date = parseDbTimestamp(timestamp)
  if (!date || isNaN(date.getTime())) return '-'

  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  const isZhCN = locale === 'zh-CN' || locale === 'zh-TW'

  if (diffMins < 1) return isZhCN ? '刚刚' : 'just now'
  if (diffMins < 60) return isZhCN ? `${diffMins}分钟前` : `${diffMins} minutes ago`
  if (diffHours < 24) return isZhCN ? `${diffHours}小时前` : `${diffHours} hours ago`
  if (diffDays < 7) return isZhCN ? `${diffDays}天前` : `${diffDays} days ago`

  return formatDbDate(timestamp, locale, { month: 'short', day: 'numeric' })
}

