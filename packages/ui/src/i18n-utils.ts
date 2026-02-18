/**
 * 多语言文本值类型
 */
export type I18nValue = Record<string, string>

/**
 * 支持的语言列表
 */
export const DEFAULT_LOCALES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko'] as const
export const DEFAULT_LOCALE = 'zh-CN' as const

/**
 * 语言显示名称映射
 */
export const localeNames: Record<string, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  'en': 'English',
  'ja': '日本語',
  'ko': '한국어',
}

/**
 * 获取语言的显示名称
 */
export function getLocaleName(locale: string): string {
  return localeNames[locale] || locale
}

/**
 * 判断一个值是否为多语言 JSON 格式
 */
export function isI18nValue(value: unknown): value is I18nValue {
  if (typeof value === 'string') {
    // 尝试解析 JSON
    try {
      const parsed = JSON.parse(value)
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    } catch {
      return false
    }
  }
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 解析多语言值（可能是 JSON 字符串或对象）
 */
export function parseI18nValue(value: string | I18nValue | null | undefined): I18nValue | null {
  if (!value) return null

  if (typeof value === 'object') {
    return value
  }

  // 尝试解析 JSON 字符串
  try {
    const parsed = JSON.parse(value)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed
    }
  } catch {
    // 不是 JSON，返回 null
  }

  return null
}

/**
 * 从多语言值中获取当前语言的文本
 *
 * @param value - 多语言 JSON 对象/字符串，或普通字符串（兼容旧数据）
 * @param locale - 当前语言
 * @param fallbackLocale - 回退语言，默认为 zh-CN
 * @returns 对应语言的文本
 */
export function getLocalizedText(
  value: string | I18nValue | null | undefined,
  locale: string,
  fallbackLocale: string = DEFAULT_LOCALE
): string {
  if (!value) return ''

  // 如果是普通字符串（旧数据格式），直接返回
  if (typeof value === 'string') {
    const parsed = parseI18nValue(value)
    if (parsed) {
      // 是 JSON 格式，按优先级获取
      return parsed[locale] || parsed[fallbackLocale] || Object.values(parsed)[0] || ''
    }
    // 普通字符串，直接返回
    return value
  }

  // 如果是对象，按优先级获取
  return value[locale] || value[fallbackLocale] || Object.values(value)[0] || ''
}

/**
 * 将旧的单语言数据迁移为多语言格式
 *
 * @param value - 原始字符串值
 * @param locale - 该值对应的语言，默认为 zh-CN
 * @returns 多语言 JSON 对象
 */
export function migrateToI18n(
  value: string | null | undefined,
  locale: string = DEFAULT_LOCALE
): I18nValue {
  if (!value) {
    return {}
  }

  // 如果已经是 JSON 格式，解析并返回
  const parsed = parseI18nValue(value)
  if (parsed) {
    return parsed
  }

  // 普通字符串，包装为多语言格式
  return { [locale]: value }
}

/**
 * 将多语言对象序列化为 JSON 字符串（用于存储到数据库）
 */
export function stringifyI18nValue(value: I18nValue): string {
  return JSON.stringify(value)
}

/**
 * 检查多语言值中某个语言是否已填写
 */
export function hasLocaleValue(value: I18nValue | null | undefined, locale: string): boolean {
  if (!value) return false
  return !!value[locale]?.trim()
}

/**
 * 获取多语言值中已填写的语言列表
 */
export function getFilledLocales(value: I18nValue | null | undefined): string[] {
  if (!value) return []
  return Object.entries(value)
    .filter(([, text]) => !!text?.trim())
    .map(([locale]) => locale)
}

/**
 * 创建空的多语言值（所有支持的语言都为空字符串）
 */
export function createEmptyI18nValue(locales: readonly string[] = DEFAULT_LOCALES): I18nValue {
  const result: I18nValue = {}
  for (const locale of locales) {
    result[locale] = ''
  }
  return result
}

/**
 * 合并多语言值（用于更新部分语言）
 */
export function mergeI18nValue(
  existing: I18nValue | null | undefined,
  updates: Partial<I18nValue>
): I18nValue {
  return {
    ...(existing || {}),
    ...updates,
  } as I18nValue
}
